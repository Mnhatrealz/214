package com.shieldxyz.touch.engine

import kotlin.math.PI
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/**
 * Shield XYZ Sensitivity Engine v2.0
 *
 * Upgrades over legacy linear touch stretchers:
 * 1. One-Euro adaptive anti-jitter filter (steady micro-aim, near-zero latency on flicks)
 * 2. Independent X/Y scaling + dual-stage smoothstep curve tuned for vertical headshot drags
 * 3. Smart edge re-anchoring to avoid hitting hard screen boundaries mid-swipe
 */
class ShieldSensitivityMath {

    data class ProcessedPoint(
        val outX: Float,
        val outY: Float,
        val reanchored: Boolean,
        val boostApplied: Float
    )

    private class PointerState {
        var active = false
        var prevRawX = 0f
        var prevRawY = 0f
        var outX = 0f
        var outY = 0f
        var lastTimestampMs = 0L
        var filteredDx = 0f
        var filteredDy = 0f
        var derivX = 0f
        var derivY = 0f
    }

    private val pointers = Array(10) { PointerState() }

    fun resetAll() {
        for (p in pointers) {
            p.active = false
        }
    }

    fun onDown(slot: Int, screenX: Float, screenY: Float, timestampMs: Long): ProcessedPoint {
        val safeSlot = slot.coerceIn(0, pointers.lastIndex)
        val p = pointers[safeSlot]
        p.active = true
        p.prevRawX = screenX
        p.prevRawY = screenY
        p.outX = screenX
        p.outY = screenY
        p.lastTimestampMs = timestampMs
        p.filteredDx = 0f
        p.filteredDy = 0f
        p.derivX = 0f
        p.derivY = 0f
        return ProcessedPoint(screenX, screenY, reanchored = false, boostApplied = 1.0f)
    }

    fun onMove(
        slot: Int,
        screenX: Float,
        screenY: Float,
        timestampMs: Long,
        screenW: Float,
        screenH: Float,
        cfg: ShieldConfig
    ): ProcessedPoint {
        val safeSlot = slot.coerceIn(0, pointers.lastIndex)
        val p = pointers[safeSlot]
        if (!p.active) {
            return onDown(safeSlot, screenX, screenY, timestampMs)
        }

        val dtMs = max(2L, timestampMs - p.lastTimestampMs).toFloat()
        val dtSec = dtMs / 1000f
        val rawDx = screenX - p.prevRawX
        val rawDy = screenY - p.prevRawY
        val speedPxPerMs = hypot(rawDx, rawDy) / dtMs

        var dx = rawDx
        var dy = rawDy
        if (cfg.oneEuro && cfg.smooth > 0) {
            val minCutoff = max(0.8f, 12.0f - (cfg.smooth / 100f) * 10.5f)
            val beta = 0.08f
            val alphaD = lowPassAlpha(1.0f, dtSec)
            p.derivX = alphaD * (rawDx / dtSec) + (1f - alphaD) * p.derivX
            p.derivY = alphaD * (rawDy / dtSec) + (1f - alphaD) * p.derivY
            val magDeriv = hypot(p.derivX, p.derivY)
            val cutoff = minCutoff + beta * (magDeriv / 120f)
            val alpha = lowPassAlpha(cutoff, dtSec)
            dx = alpha * rawDx + (1f - alpha) * p.filteredDx
            dy = alpha * rawDy + (1f - alpha) * p.filteredDy
            p.filteredDx = dx
            p.filteredDy = dy
        }

        val t = ((speedPxPerMs - 0.35f) / 2.2f).coerceIn(0f, 1f)
        val smoothStep = t * t * (3f - 2f * t)
        val boost = if (cfg.headshotCurve) {
            1.0f + (cfg.flickBoost - 1.0f) * smoothStep
        } else {
            1.0f
        }

        // Aim Safe: asymmetric upward lift & gentle directional bias strictly gated on real finger motion
        var effectiveDy = dy
        val moveMag = hypot(dx, dy)
        if (cfg.aimSafe && cfg.aimSafeLevel > 0 && moveMag > 0.05f) {
            val ratio = cfg.aimSafeLevel.coerceIn(0, 35) / 100f
            effectiveDy = when {
                dy < 0f -> dy * (1.0f + ratio * 1.15f)
                dy > 0f -> dy * (1.0f - ratio * 0.25f)
                else -> 0f
            }
            effectiveDy -= moveMag * (ratio * 0.35f)
        }

        var nextX = p.outX + dx * cfg.sensX * boost
        var nextY = p.outY + effectiveDy * cfg.sensY * boost

        val margin = 12f
        val maxW = max(margin * 2f + 1f, screenW - margin)
        val maxH = max(margin * 2f + 1f, screenH - margin)
        var reanchored = false

        if (cfg.edgeReanchor) {
            if (nextX < margin || nextX > maxW || nextY < margin || nextY > maxH) {
                nextX = screenW * 0.5f
                nextY = screenH * 0.5f
                reanchored = true
            }
        } else {
            nextX = min(maxW, max(margin, nextX))
            nextY = min(maxH, max(margin, nextY))
        }

        p.prevRawX = screenX
        p.prevRawY = screenY
        p.outX = nextX
        p.outY = nextY
        p.lastTimestampMs = timestampMs

        return ProcessedPoint(nextX, nextY, reanchored, boost)
    }

    fun onUp(slot: Int): ProcessedPoint {
        val safeSlot = slot.coerceIn(0, pointers.lastIndex)
        val p = pointers[safeSlot]
        val x = p.outX
        val y = p.outY
        p.active = false
        return ProcessedPoint(x, y, reanchored = false, boostApplied = 1.0f)
    }

    private fun lowPassAlpha(cutoffHz: Float, dtSec: Float): Float {
        val tau = 1.0f / (2.0f * PI.toFloat() * max(0.01f, cutoffHz))
        return 1.0f / (1.0f + tau / max(0.0005f, dtSec))
    }
}
