package cn.he.desk

import org.json.JSONObject

private val starterGarmentPhotos = mapOf(
    "cardigan" to "cardigan-blue",
    "floral-skirt" to "dress-floral",
    "mary-jane" to "shoes-mary-jane",
    "long-sleeve" to "sweater-oat",
    "trousers" to "trousers-sage",
    "puffer" to "jacket-beige",
    "short-sleeve" to "tshirt-peach",
    "knit-beanie" to "hat-blue"
)

private val starterGarmentLead = listOf("cardigan", "floral-skirt", "mary-jane")

internal fun starterGarments(catalog: JSONObject): List<JSONObject> {
    val keys = catalog.keys().asSequence().toList()
    val ordered = starterGarmentLead.filter { it in keys } + keys.filterNot { it in starterGarmentLead }
    return ordered.map { key ->
        val spec = catalog.getJSONObject(key)
        val category = when (spec.getString("slot")) {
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
        JSONObject()
            .put("id", "starter-$key")
            .put("name", spec.getString("name"))
            .put("model", key)
            .put("photo", "/assets/samples/garments/sample-garment-${starterGarmentPhotos[key] ?: key}-thumb.webp")
            .put("category", category)
            .put("season", season)
            .put("size", "90")
            .put("fit", "合身")
            .put("care", "可穿")
            .put("lifecycle", "在用")
    }
}

internal fun starterBooks(): List<JSONObject> {
    fun book(key: String, name: String, tag: String, prompt: String) = JSONObject()
        .put("id", "starter-book-$key")
        .put("name", name)
        .put("tag", tag)
        .put("photo", "/assets/samples/books/sample-book-$key.webp")
        .put("language", "中文")
        .put("summary", prompt)
        .libStates("在家", "未读")
    return listOf(
        book("animal-friends", "动物朋友", "认知", "谁的鼻子最长？谁的脖子最高？和宝宝轮流指一指，再模仿它们走路。"),
        book("moon-boat-design", "晚安小月亮", "语言", "小兔抱着谁睡着了？和宝宝一起给画里的小兔、小熊和月亮道晚安。"),
        book("color-kitten", "颜色小猫", "艺术", "小猫看见了几种颜色的树叶？挑一片最喜欢的，在家里找找同样的颜色。"),
        book("touch-sheep", "小手摸一摸", "感官", "猜猜小羊的毛摸起来是什么感觉。一起摸摸毛巾和桌面，说说哪里不一样。"),
        book("feelings", "我的情绪书", "情绪", "哪朵云在笑，哪朵云在哭？学学小云朵的表情，再说说今天的心情。"),
        book("bunny-brushing", "小手刷一刷", "生活", "小兔手里拿着什么？跟着小兔做刷牙的动作，别忘了里面的小牙齿。")
    )
}
