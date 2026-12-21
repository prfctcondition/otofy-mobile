package com.otofy.player

// Resolved URLs stay in process memory for short seeks and immediate replays only.
internal class StreamCache<T : Any>(private val now: () -> Long) {
    private val slots = LinkedHashMap<String, Pair<Long,T>>()
    private var generation = 0L

    @Synchronized fun invalidate(id: String? = null) {
        generation++
        if (id == null) slots.clear() else slots.remove(id)
    }

    fun resolve(id: String, load: () -> T): T {
        val epoch = synchronized(this) {
            val time = now()
            slots.entries.removeAll { time - it.value.first >= 90_000L }
            slots[id]?.let { return it.second }
            generation
        }
        val value = load()
        synchronized(this) {
            if (generation == epoch && !Thread.currentThread().isInterrupted) {
                if (slots.size >= 8) slots.remove(slots.keys.first())
                slots[id] = now() to value
            }
        }
        return value
    }
}
