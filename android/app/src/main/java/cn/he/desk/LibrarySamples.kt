package cn.he.desk

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import org.json.JSONObject

@Composable
internal fun LibraryNav.wardrobeSamples(owned: List<JSONObject>): List<JSONObject> {
    if (books || !ui.home().optBoolean("demo", true)) return emptyList()
    val stock = remember {
        val catalog = JSONObject(resourceBytes(ui.context, STAGE_DIR + "manifest.json").decodeToString())
            .getJSONObject("templates")
        wardrobeSamples(catalog)
    }
    return stock.filterNot { sample -> owned.any { it.libId == sample.libId } }
}

internal fun wardrobeSamples(catalog: JSONObject) = fittingStock(catalog).onEach { item ->
    val key = item.lib("template")
    val category = when (catalog.getJSONObject(key).getString("slot")) {
        "top" -> "上装"
        "outer" -> "外套"
        "dress" -> "连体衣"
        "bottom" -> "下装"
        "shoes" -> "鞋袜"
        "socks" -> "袜子"
        "headwear" -> "帽子"
        else -> "其他"
    }
    val season = when (key) {
        "dress", "shorts", "short-sleeve", "daisy-hat", "floral-skirt" -> "夏季"
        "puffer", "knit-beanie", "knee-socks" -> "秋冬"
        "canvas-sneaker", "mary-jane", "ankle-socks" -> "四季"
        else -> "春秋"
    }
    item.put("category", category).put("season", season)
}

// Display-only rows. Keep these out of the inventory used for reading, matching and editing.
internal fun sampleBooks(): List<JSONObject> {
    fun book(key: String, name: String, tag: String, prompt: String) = JSONObject()
        .put("id", "sample-book-$key").put("name", name).put("tag", tag)
        .put("photo", "/assets/samples/books/sample-book-$key.webp")
        .put("readingStatus", "示例").put("prompt", prompt).put("exclude", true)
    return listOf(
        book("animal-friends", "动物朋友", "认知", "谁的鼻子最长？谁的脖子最高？和宝宝轮流指一指，再模仿它们走路。"),
        book("moon-boat-design", "晚安小月亮", "语言", "小兔抱着谁睡着了？和宝宝一起给画里的小兔、小熊和月亮道晚安。"),
        book("color-kitten", "颜色小猫", "艺术", "小猫看见了几种颜色的树叶？挑一片最喜欢的，在家里找找同样的颜色。"),
        book("touch-sheep", "小手摸一摸", "感官", "猜猜小羊的毛摸起来是什么感觉。一起摸摸毛巾和桌面，说说哪里不一样。"),
        book("feelings", "我的情绪书", "情绪", "哪朵云在笑，哪朵云在哭？学学小云朵的表情，再说说今天的心情。"),
        book("bunny-brushing", "小手刷一刷", "生活", "小兔手里拿着什么？跟着小兔做刷牙的动作，别忘了里面的小牙齿。")
    )
}
