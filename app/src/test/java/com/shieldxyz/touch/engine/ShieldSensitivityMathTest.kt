package com.shieldxyz.touch.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ShieldSensitivityMathTest {

    @Test
    fun slowMicroMoveAppliesMinimalBoostAndIndependentXY() {
        val math = ShieldSensitivityMath()
        val cfg = ShieldConfig(
            sensX = 1.5f,
            sensY = 3.0f,
            flickBoost = 2.5f,
            smooth = 0,
            oneEuro = false,
            edgeReanchor = false,
            headshotCurve = true,
            aimSafe = false
        )

        math.onDown(0, 500f, 1000f, 0L)
        // Very slow micro drag: 1px right, 2px up over 50ms -> speed = 0.044 px/ms (< 0.35 threshold)
        val pt = math.onMove(0, 501f, 998f, 50L, 1080f, 2400f, cfg)

        assertEquals(1.0f, pt.boostApplied, 0.001f)
        assertEquals(501.5f, pt.outX, 0.01f)
        assertEquals(994.0f, pt.outY, 0.01f)
        assertFalse(pt.reanchored)
    }

    @Test
    fun fastFlickTriggersSmoothstepBoost() {
        val math = ShieldSensitivityMath()
        val cfg = ShieldConfig(
            sensX = 2.0f,
            sensY = 4.0f,
            flickBoost = 3.0f,
            smooth = 0,
            oneEuro = false,
            edgeReanchor = false,
            headshotCurve = true,
            aimSafe = false
        )

        math.onDown(0, 500f, 1200f, 100L)
        // Fast vertical flick: 60px in 10ms -> speed = 6.0 px/ms (> 2.55 max curve)
        val pt = math.onMove(0, 500f, 1140f, 110L, 1080f, 2400f, cfg)

        assertEquals(3.0f, pt.boostApplied, 0.001f)
        // dy = -60 * 4.0 * 3.0 = -720 -> 1200 - 720 = 480
        assertEquals(480f, pt.outY, 0.1f)
    }

    @Test
    fun edgeReanchorPreventsBoundaryStuck() {
        val math = ShieldSensitivityMath()
        val cfg = ShieldConfig(
            sensX = 10.0f,
            sensY = 10.0f,
            flickBoost = 1.0f,
            oneEuro = false,
            edgeReanchor = true,
            headshotCurve = false,
            aimSafe = false
        )

        math.onDown(0, 1000f, 1000f, 0L)
        // Moving +20px X * 10 = +200 -> 1200 > 1068 -> reanchors to center (540, 1200)
        val pt = math.onMove(0, 1020f, 1000f, 10L, 1080f, 2400f, cfg)

        assertTrue(pt.reanchored)
        assertEquals(540f, pt.outX, 0.1f)
        assertEquals(1200f, pt.outY, 0.1f)
    }

    @Test
    fun oneEuroFilterDampensJitterOnTinyMovements() {
        val math = ShieldSensitivityMath()
        val cfg = ShieldConfig(
            sensX = 2.0f,
            sensY = 2.0f,
            flickBoost = 1.0f,
            smooth = 80,
            oneEuro = true,
            edgeReanchor = false,
            headshotCurve = false
        )

        math.onDown(0, 500f, 1000f, 0L)
        val jittered = math.onMove(0, 502f, 1000f, 16L, 1080f, 2400f, cfg)
        // Without filtering: 500 + 2 * 2 = 504. With One-Euro filter, displacement is dampened < 504.
        assertTrue(jittered.outX > 500f && jittered.outX < 504f)
    }

    @Test
    fun aimSafeZeroMotionProducesZeroLift() {
        val math = ShieldSensitivityMath()
        val cfg = ShieldConfig(
            sensX = 2.0f,
            sensY = 4.0f,
            oneEuro = false,
            edgeReanchor = false,
            headshotCurve = false,
            aimSafe = true,
            aimSafeLevel = 35
        )

        math.onDown(0, 540f, 1200f, 0L)
        val pt = math.onMove(0, 540f, 1200f, 16L, 1080f, 2400f, cfg)
        assertEquals(540f, pt.outX, 0.001f)
        assertEquals(1200f, pt.outY, 0.001f)
    }

    @Test
    fun aimSafeUpwardBoostAndMicroLiftOnMotion() {
        val math = ShieldSensitivityMath()
        val cfg = ShieldConfig(
            sensX = 2.0f,
            sensY = 4.0f,
            oneEuro = false,
            edgeReanchor = false,
            headshotCurve = false,
            aimSafe = true,
            aimSafeLevel = 20
        )

        math.onDown(0, 500f, 1000f, 0L)
        // Pure horizontal tracking 10px right -> subtle upward micro-lift (< 1000f)
        val ptHoriz = math.onMove(0, 510f, 1000f, 16L, 1080f, 2400f, cfg)
        assertEquals(520f, ptHoriz.outX, 0.01f)
        assertTrue(ptHoriz.outY < 1000f)

        // Real upward drag 10px up -> boosted higher than plain 4.0x (10 * 4 = 40px)
        val yBeforeUp = ptHoriz.outY
        val ptUp = math.onMove(0, 510f, 990f, 32L, 1080f, 2400f, cfg)
        assertTrue((yBeforeUp - ptUp.outY) > 40f)
    }
}
