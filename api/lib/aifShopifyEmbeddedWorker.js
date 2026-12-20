import { randomUUID } from "node:crypto";
import {
  processAifShopifyOutboxBatch,
  recordAifShopifyWorkerHealth,
  getAifShopifySyncHealth,
  syncAifShopifyNewness,
  syncAifShopifyNewnessVisibility,
} from "./aifShopify.js";
import { processAifShopifyInboundBatch } from "./aifShopifyInbound.js";
import { processAifShopifyImageOutboxBatch, enqueueAifShopifyImageBacklog } from "./aifShopifyImages.js";
import { processAifShopifyOrderBatch } from "./aifShopifyOrders.js";
import { processAifShopifyWarehouseBatch } from "./aifShopifyWarehouse.js";

import { processAifShopifyPriceSyncBatch } from "./aifShopifyPriceSync.js";
import { processAifShopifyPrpSyncBatch } from "./aifShopifyPrp.js";
import { processAifShopifyColorSync } from "./aifShopifyColorSync.js";

const GLOBAL_STATE_KEY = Symbol.for("allin.shopify.embeddedWorker");

function envBool(value, fallback = false) {
  if (value === undefined || value === null || value === "") return fallback;
  return ["1", "true", "yes", "on", "igen"].includes(String(value).trim().toLowerCase());
}

function boundedInt(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function schedule(state, delayMs) {
  if (state.stopped) return;
  state.timer = setTimeout(() => {
    void tick(state);
  }, delayMs);

  // The HTTP server keeps the process alive. This timer alone should not block shutdown.
  state.timer.unref?.();
}

async function persistHealth(state, patch) {
  try { await recordAifShopifyWorkerHealth(state.pool,state.instanceId,patch); }
  catch(error) { console.error('AIF Shopify health persistence failed',error?.message||String(error)); }
}

async function logHealth(state) {
  if(Date.now()-Number(state.lastHealthCheck||0)<60000)return;
  state.lastHealthCheck=Date.now();
  try {
    const health=await getAifShopifySyncHealth(state.pool);
    const fingerprint=JSON.stringify(health.warnings);
    if(fingerprint!==state.lastHealthFingerprint || Date.now()-Number(state.lastHealthLog||0)>300000) {
      const payload={instanceId:state.instanceId,queue:health.queue,warnings:health.warnings,
        globalBlock:health.safety.global,reason:health.safety.reason,
        orderIds:health.safety.orderIds.slice(0,20),heldVariants:health.safety.variantIds.length};
      if(health.ok)console.log('AIF Shopify sync health OK',JSON.stringify(payload));
      else console.warn('AIF SHOPIFY SYNC ATTENTION',JSON.stringify(payload));
      state.lastHealthFingerprint=fingerprint;state.lastHealthLog=Date.now();
    }
  } catch(error) { console.error('AIF Shopify health check failed',error?.message||String(error)); }
}

async function tick(state) {
  if (state.stopped || state.running) return;
  state.running = true;
  state.tickOutcome={phase:'running',lastError:null,blocked:null};
  await persistHealth(state,state.tickOutcome);

  try {
    // AIF_SHOPIFY_IMAGE_V8: a regi 274+ Shopify termeknel meg nem volt
    // kep-queue; egyszeri indulasi idempotens potlas, kulon valtozatlan
    // kepszinkron queue. Sikertelen DB lekerdezes utan kovetkezo tick probalja.
    if (!state.imageBacklogSeeded) {
      try {
        const seeded=await enqueueAifShopifyImageBacklog(state.pool);
        state.imageBacklogSeeded=true;
        console.log('AIF Shopify V8 image catchup',JSON.stringify(seeded));
      } catch(error) {
        console.error('AIF Shopify V8 image catchup failed',error?.message||String(error));
      }
    }

    // A termékképek külön tartós soron követik a galéria-módosításokat.
    // Nem érintik a készlethez használt Shopify outboxot.
    let images = { processed: 0, errors: 0, waiting: 0 };
    try {
      images = await processAifShopifyImageOutboxBatch(state.pool, { limit: 3 });
      if (images.processed || images.errors) {
        console.log("AIF Shopify image sync batch", JSON.stringify({ instanceId: state.instanceId, ...images }));
      }
    } catch (error) {
      console.error("AIF Shopify image sync batch error", error?.message || String(error));
    }


    const inbound = await processAifShopifyInboundBatch(state.pool, {
      limit: state.limit,
    });
    if (inbound.claimed || inbound.errors || inbound.ignored) {
      console.log("AIF Shopify embedded inbound batch", JSON.stringify({
        instanceId: state.instanceId,
        ...inbound,
      }));
    }

    // Másik Render instance vagy kézi Shopify process már dolgozik.
    // Nem próbáljuk ugyanabban a tickben még kétszer megszerezni ugyanazt a DB lockot.
    if (inbound.lockSkipped) {
      schedule(state, state.idleDelayMs);
      return;
    }

    const orders = await processAifShopifyOrderBatch(state.pool, {
      limit: state.limit,
    });
    if (orders.claimed || orders.errors || orders.ignored) {
      console.log("AIF Shopify embedded order batch", JSON.stringify({
        instanceId: state.instanceId,
        ...orders,
      }));
    }

    if (orders.lockSkipped) {
      schedule(state, state.idleDelayMs);
      return;
    }

    // Shopify ordered products go to the internal Shopify Raktár once, with a
    // completely independent SHOPIFY-xxxxxx Aviz before outgoing stock sync.
    const warehouse = await processAifShopifyWarehouseBatch(state.pool, {limit:state.limit});
    if (warehouse.processed || warehouse.errors) {
      console.log("AIF Shopify warehouse Aviz batch",JSON.stringify({instanceId:state.instanceId,...warehouse}));
    }
    // Failed allocations are handled by the scoped inventory safety check below.
    // Persisted failures are scoped by the outbox guard. Never bypass a global
    // initialization/audit block or a processor owned by another instance.
    if (warehouse.blocked || warehouse.lockSkipped) {
      state.tickOutcome={phase:'waiting',lastError:null,blocked:warehouse.blocked||'shopify_processor_busy'};
      if(warehouse.blocked)console.warn('AIF SHOPIFY SYNC BLOCKED',JSON.stringify(state.tickOutcome));
      schedule(state,state.errorDelayMs);
      return;
    }

    const outbound = await processAifShopifyOutboxBatch(state.pool, {
      limit: state.limit,
      upstreamErrors:{orders:orders.errors||0,warehouse:warehouse.errors||0,
        orderIds:(warehouse.errorItems||[]).map(item=>item.orderId).filter(Boolean)},
    });
    state.tickOutcome={phase:outbound.blocked?'waiting':'idle',lastError:null,
      blocked:outbound.blocked||null,heldVariants:outbound.safety?.variantIds?.length||0,
      lastBatch:{processed:outbound.processed||0,success:outbound.success||0,errors:outbound.errors||0,held:outbound.held||0},
      ...(outbound.success?{lastProgressAt:new Date().toISOString()}:{} )};
    if (outbound.processed || outbound.errors || outbound.superseded || outbound.blocked) {
      console.log("AIF Shopify embedded sync batch", JSON.stringify({
        instanceId: state.instanceId,
        ...outbound,
      }));
    }

    if (outbound.lockSkipped) {
      schedule(state, state.idleDelayMs);
      return;
    }


    // Independent durable price queue. Inventory/order work keeps priority.
    // Failure here never fails the stock batch. Try again after 5 seconds.
    if (Date.now() - Number(state.lastPriceSyncAt || 0) >= 5000) {
      state.lastPriceSyncAt = Date.now();
      try {
        const prices = await processAifShopifyPriceSyncBatch(state.pool, { limit: 3 });
        if (prices.queued || prices.processed) {
          console.log("AIF Shopify price sync batch", JSON.stringify({ instanceId: state.instanceId, ...prices }));
        }
      } catch (error) {
        state.lastPriceSyncAt = Date.now() + 25000;
        console.error("AIF Shopify price sync batch error", error?.message || String(error));
      }
    }

    // PRP is a separate, optional storefront reference price. A missing field
    // or a Shopify error cannot fail the stock or selling-price batch.
    if (Date.now() - state.lastPrpSyncAt >= 15000) {
      state.lastPrpSyncAt = Date.now();
      try {
        const prp = await processAifShopifyPrpSyncBatch(state.pool);
        if (prp.processed) {
          const log = prp.blocked || prp.retry ? console.warn : console.log;
          log("AIF Shopify PRP batch", JSON.stringify({ instanceId:state.instanceId, ...prp }));
        }
      } catch (error) {
        state.lastPrpSyncAt = Date.now() + 45000;
        console.error("AIF Shopify PRP sync error", error?.message || String(error));
      }
    }

    let newness = null;

    const newnessNow =
      Date.now();

    if (
      newnessNow -
        Number(
          state.lastNewnessSyncAt || 0
        )
      >= state.newnessIntervalMs
    ) {
      /*
       * Az időpontot a futás ELŐTT állítjuk,
       * hogy Shopify/API hiba esetén se próbálja
       * 500 ms-onként ugyanazt újra.
       */
      state.lastNewnessSyncAt =
        newnessNow;

      try {
        newness =
          await syncAifShopifyNewness(
            state.pool,
            {
              days:
                state.newnessDays,
            },
          );

        const visibility =
          await syncAifShopifyNewnessVisibility({
            desired:
              newness?.desired,
            dryRun:
              false,
          });

        newness = {
          ...newness,
          visibility,
        };

        if (
          newness?.added ||
          newness?.removed ||
          newness?.errors ||
          newness?.visibility?.changed
        ) {
          console.log(
            "AIF Shopify embedded newness sync",
            JSON.stringify({
              instanceId:
                state.instanceId,
              ...newness,
            }),
          );
        }
      } catch (error) {
        console.error(
          "AIF Shopify embedded newness sync error",
          {
            instanceId:
              state.instanceId,
            message:
              error?.message ||
              String(error),
            code:
              error?.code || null,
          },
        );
      }
    }

    // Keep catalog maintenance last. A failed color check never changes
    // stock worker health or prevents orders, prices or PRP from syncing.
    if (outbound.enabled && !outbound.blocked && !outbound.held && !outbound.errors &&
        !warehouse.errors && !orders.errors && Date.now() >= state.nextColorSyncAt) {
      state.nextColorSyncAt = Date.now() + 60000;
      try {
        const color = await processAifShopifyColorSync(state.pool);
        if (!["idle", "disabled", "retry"].includes(color.status)) {
          state.nextColorSyncAt = Date.now() + (color.status === "busy" ? 10000 : 5000);
        }
        if (color.status === "retry") console.error("AIF Shopify color retry", color.productId, color.error);
        else if (color.status === "changed" || color.status === "partial") {
          console.log("AIF Shopify colors", JSON.stringify(color));
        }
      } catch (error) {
        console.error("AIF Shopify color sync error", error?.message || String(error));
      }
    }

    if (!inbound.enabled && !orders.enabled && !outbound.enabled) {
      schedule(state, state.disabledDelayMs);
    } else {
      const hadWork = Boolean(
        inbound.claimed ||
        orders.claimed ||
        outbound.processed ||
        warehouse.processed ||
        images.processed ||
        newness?.added ||
        newness?.removed ||
        newness?.visibility?.changed
      );
      const onlyHeld = !outbound.success && (outbound.blocked || outbound.held || warehouse.errors || orders.errors);
      schedule(state, onlyHeld ? state.errorDelayMs : hadWork ? state.busyDelayMs : state.idleDelayMs);
    }
  } catch (error) {
    state.tickOutcome={phase:'error',lastError:error?.message||String(error),blocked:null};
    console.error("AIF Shopify embedded sync error", {
      instanceId: state.instanceId,
      message: error?.message || String(error),
      code: error?.code || null,
    });
    schedule(state, state.errorDelayMs);
  } finally {
    await persistHealth(state,state.tickOutcome);
    await logHealth(state);
    state.running = false;
  }
}

export function startAifShopifyEmbeddedWorker(pool, options = {}) {
  if (!pool || typeof pool.connect !== "function") {
    throw new Error("Az AIF Shopify beágyazott workerhez érvényes PostgreSQL pool szükséges.");
  }

  const existing = globalThis[GLOBAL_STATE_KEY];
  if (existing?.started && !existing.stopped) return existing;

  const enabled = envBool(process.env.SHOPIFY_SYNC_ENABLED, false);
  const embeddedEnabled = envBool(process.env.SHOPIFY_EMBEDDED_WORKER_ENABLED, true);

  const state = {
    started: false,
    stopped: false,
    running: false,
    timer: null,
    pool,
    instanceId: randomUUID(),
    limit: boundedInt(
      options.limit ?? process.env.SHOPIFY_SYNC_BATCH_LIMIT,
      20,
      1,
      100,
    ),
    idleDelayMs: boundedInt(
      options.idleDelayMs ?? process.env.SHOPIFY_SYNC_IDLE_MS,
      2000,
      500,
      60000,
    ),
    busyDelayMs: boundedInt(
      options.busyDelayMs ?? process.env.SHOPIFY_SYNC_BUSY_MS,
      500,
      100,
      10000,
    ),
    disabledDelayMs: 30000,
    errorDelayMs: 15000,

    newnessIntervalMs: boundedInt(
      options.newnessIntervalMs ??
        process.env.SHOPIFY_NEWNESS_SYNC_MS,
      3_600_000,
      60_000,
      86_400_000,
    ),

    newnessDays: boundedInt(
      options.newnessDays ??
        process.env.SHOPIFY_NEWNESS_DAYS,
      30,
      1,
      365,
    ),

    lastNewnessSyncAt: 0,
    lastPriceSyncAt: 0,
    lastPrpSyncAt: 0,
    nextColorSyncAt: 0,
    imageBacklogSeeded: false,
  };

  globalThis[GLOBAL_STATE_KEY] = state;

  if (!embeddedEnabled) {
    console.log("AIF Shopify embedded worker disabled by SHOPIFY_EMBEDDED_WORKER_ENABLED=false");
    return state;
  }

  if (!enabled) {
    console.log("AIF Shopify embedded worker not started because SHOPIFY_SYNC_ENABLED=false");
    return state;
  }

  state.started = true;
  console.log("AIF Shopify embedded worker started", JSON.stringify({
    instanceId: state.instanceId,
    limit: state.limit,
    idleDelayMs: state.idleDelayMs,
  }));

  schedule(state, 250);
  return state;
}

export function stopAifShopifyEmbeddedWorker() {
  const state = globalThis[GLOBAL_STATE_KEY];
  if (!state) return false;

  state.stopped = true;
  state.started = false;
  if (state.timer) clearTimeout(state.timer);
  state.timer = null;
  return true;
}
