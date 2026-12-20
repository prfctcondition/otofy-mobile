package com.otofy.player

// Each occurrence has its own key, even when the song is repeated.
internal class QueueOrder {
    var original = emptyList<Int>()
    var shuffled = false
    var pending = emptyList<Int>()

    fun insert(keys: List<Int>, current: Int, next: Boolean): Int {
        val tail = keys.drop(current + 1)
        val remaining = if (keys[current] in pending) pending.drop(pending.indexOf(keys[current]) + 1) else pending
        val count = tail.zip(remaining).takeWhile { it.first == it.second }.size
        return if (next) current + 1 + count else keys.size
    }

    fun reorder(keys: List<Int>, current: Int): List<Int> {
        val prefix = keys.take(current + 1 + keys.drop(current + 1)
            .zip(pending).takeWhile { it.first == it.second }.size)
        val tail = keys.drop(prefix.size)
        shuffled = !shuffled
        val order = original.withIndex().associate { it.value to it.index }
        return prefix + if (shuffled) tail.shuffled() else tail.sortedBy { order[it] }
    }
}
