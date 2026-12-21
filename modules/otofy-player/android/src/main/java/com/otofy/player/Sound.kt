package com.otofy.player

import android.content.Context
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import org.json.JSONObject
import java.nio.ByteBuffer
import kotlin.math.*

internal data class Sound(val bands: DoubleArray = DoubleArray(10), val mono: Boolean = false,
    val normalize: Boolean = false, val fade: Int = 0) {
    companion object {
        fun parse(json: String): Sound {
            val obj = JSONObject(json)
            return Sound(DoubleArray(10) { (obj.optJSONArray("bands")?.optDouble(it,0.0) ?: 0.0).coerceIn(-12.0,12.0) },
                obj.optBoolean("mono"), obj.optBoolean("normalize"), obj.optInt("fade").coerceIn(0,12))
        }
    }
}

internal class Tone(val config: Sound, private val rate: Int, val analyze: Boolean) {
    private val hz = intArrayOf(32,64,125,250,500,1000,2000,4000,8000,16000)
    private val a1 = DoubleArray(10)
    private val a2 = DoubleArray(10)
    private val k = DoubleArray(10)
    private val gain = DoubleArray(10)
    private val s1 = DoubleArray(20)
    private val s2 = DoubleArray(20)
    val levels = DoubleArray(10)
    private var envelope = 0.0
    private var scale = 1.0
    private val attack = exp(-1.0 / (rate * 0.012))
    private val release = exp(-1.0 / (rate * 0.6))
    private val decay = exp(-1.0 / (rate * 0.15))
    init {
        for (i in hz.indices) {
            if (hz[i] >= rate / 2) continue
            val w = 2 * PI * hz[i] / rate
            val a = 10.0.pow(config.bands[i] / 40)
            val alpha = sin(w) / (2.8 * a)
            k[i] = alpha / (1 + alpha)
            a1[i] = -2 * cos(w) / (1 + alpha)
            a2[i] = (1 - alpha) / (1 + alpha)
            gain[i] = a*a - 1
        }
    }

    fun sample(value: Double, channel: Int): Double {
        var x = value
        for (i in 0..9) {
            if (!analyze && gain[i] == 0.0) continue
            val j = i + channel * 10
            val band = k[i] * x + s1[j]
            s1[j] = s2[j] - a1[i] * band
            s2[j] = -k[i] * x - a2[i] * band
            x += gain[i] * band
            if (analyze && channel == 0) levels[i] = max(levels[i] * decay, abs(band))
        }
        return x
    }

    fun volume(peak: Double): Double {
        if (!config.normalize) return 1.0
        val speed = if (peak > envelope) attack else release
        envelope = speed * envelope + (1 - speed) * peak
        val target = (0.32 / max(envelope, 0.16)).coerceIn(0.1, 2.0)
        scale += (target - scale) * (1 - if (target < scale) attack else release)
        return scale
    }
}

@UnstableApi
internal class SoundProcessor : BaseAudioProcessor() {
    @Volatile var sound = Sound()
    @Volatile var analyzing = false
    @Volatile var levels = DoubleArray(10)
    private var tone: Tone? = null
    override fun onConfigure(input: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat =
        if (input.encoding == C.ENCODING_PCM_16BIT && input.channelCount in 1..2) input else AudioProcessor.AudioFormat.NOT_SET
    override fun onFlush() { tone = null }
    override fun queueInput(input: ByteBuffer) {
        // Media3 may drain the pipeline with the shared EMPTY_BUFFER.
        if (!input.hasRemaining()) return
        val out = replaceOutputBuffer(input.remaining())
        val config = sound
        val spectrum = analyzing
        if (!spectrum && !config.mono && !config.normalize && config.bands.all { it == 0.0 }) {
            out.put(input).flip()
            return
        }
        val dsp = tone?.takeIf { it.config === config && it.analyze == spectrum }
            ?: Tone(config, inputAudioFormat.sampleRate, spectrum).also { tone = it }
        val stereo = inputAudioFormat.channelCount == 2
        while (input.remaining() >= inputAudioFormat.bytesPerFrame) {
            val left = input.short / 32768.0
            val right = if (stereo) input.short / 32768.0 else left
            val mid = (left + right) * 0.5
            val a = dsp.sample(if (config.mono) mid else left, 0)
            val b = if (stereo && !config.mono) dsp.sample(right, 1) else a
            val scale = dsp.volume(max(abs(a), abs(b))) * 32768.0
            out.putShort((a * scale).toInt().coerceIn(-32768,32767).toShort())
            if (stereo) out.putShort((b * scale).toInt().coerceIn(-32768,32767).toShort())
        }
        if (spectrum) levels = dsp.levels.copyOf()
        out.flip()
    }
}

@UnstableApi
internal class SoundRenderers(context: Context, private val processor: SoundProcessor) : DefaultRenderersFactory(context) {
    override fun buildAudioSink(context: Context, enableFloatOutput: Boolean, enableAudioTrackPlaybackParams: Boolean): AudioSink =
        DefaultAudioSink.Builder(context).setAudioProcessors(arrayOf(processor)).build()
}
