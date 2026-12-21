package com.otofy.player

import org.junit.Assert.*
import org.junit.Test
import kotlin.math.*

class ToneTest {
    @androidx.media3.common.util.UnstableApi
    @Test fun emptyPipelineInputIsANoOp() {
        val processor = SoundProcessor()
        repeat(2) {
            processor.queueInput(androidx.media3.common.audio.AudioProcessor.EMPTY_BUFFER)
            assertFalse(processor.output.hasRemaining())
        }
    }

    @Test fun flatIsTransparentAndPeakBoostIsCalibrated() {
        for (db in listOf(-12.0,0.0,12.0)) {
            val tone = Tone(Sound(DoubleArray(10).apply { this[5] = db }),48000,true)
            var peak = 0.0
            repeat(4800) { i ->
                val x = sin(2 * PI * i / 48)
                val y = tone.sample(x,0)
                if (db == 0.0) assertEquals(x,y,1e-10)
                if (i > 2400) peak = max(peak,abs(y))
                assertEquals(0.0,tone.sample(0.0,1),1e-10)
            }
            assertEquals(db,20*log10(peak),0.05)
            assertTrue(tone.levels[5] > tone.levels[0])
        }
    }

    @Test fun gainIsBounded() {
        val tone = Tone(Sound(normalize=true),44100,false)
        repeat(200000) { assertTrue(tone.volume(if(it<100000) 0.0 else 1.0) in 0.1..2.0) }
        assertTrue(tone.volume(1.0) < .4)
    }
}
