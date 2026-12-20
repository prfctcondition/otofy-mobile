package com.otofy.player

internal object DemoQueue {
    data class Track(val id: String, val title: String)
    val tracks = listOf(Track("dawn", "Dawn"), Track("dusk", "Dusk"))
    const val DURATION_MS = 16_000L

    fun resumeIndex(id: String?) = tracks.indexOfFirst { it.id == id }.coerceAtLeast(0)
    fun resumePosition(position: Long) = position.coerceIn(0L, DURATION_MS - 1)
}
