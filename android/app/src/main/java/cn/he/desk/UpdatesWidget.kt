package cn.he.desk

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.Executors

internal data class WidgetCounts(val worn: Int, val reading: Int, val wash: Int)

internal fun widgetCounts(today: String, rows: (String) -> List<JSONObject>): WidgetCounts {
    fun JSONObject.key(name: String) = if (isNull(name)) "" else optString(name)
    val child = rows("settings").find { it.optString("id") == "home" }?.key("childId").orEmpty().ifBlank { "home" }
    fun records(kind: String) = rows(kind).filter {
        val owner = it.key(if (kind == "garments") "assignedChildId" else "childId")
        !it.optBoolean("deleted") && !it.optBoolean("archived") && (owner.isBlank() || owner == child) &&
            (kind == "garments" || it.optString("date") == today)
    }
    val worn = mutableSetOf<String>()
    for (record in records("wear")) {
        val ids = record.optJSONArray("garmentIds") ?: continue
        for (i in 0 until ids.length()) if (!ids.isNull(i) && ids.optString(i).isNotBlank()) worn.add(ids.optString(i))
    }
    return WidgetCounts(worn.size, records("reading").size, records("garments").count { it.optString("care") == "待洗" })
}

class DeskWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val pending = goAsync()
        val app = context.applicationContext
        executor.execute {
            try { render(app, manager, ids) } finally { pending?.finish() }
        }
    }

    companion object {
        private val executor = Executors.newSingleThreadExecutor()

        fun refresh(context: Context) {
            val app = context.applicationContext
            executor.execute {
                val manager = AppWidgetManager.getInstance(app) ?: return@execute
                val ids = manager.getAppWidgetIds(ComponentName(app, DeskWidget::class.java))
                if (ids.isNotEmpty()) render(app, manager, ids)
            }
        }

        private fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val views = RemoteViews(context.packageName, R.layout.updates_widget)
            val today = LocalDate.now(ZoneId.of("Asia/Shanghai"))
            val weather = context.getSharedPreferences("desk", 0).getString("weatherText", "").orEmpty().ifBlank { "查看今日天气" }
            views.setTextViewText(R.id.updates_weather, "${today.monthValue}月${today.dayOfMonth}日 · ${weather.take(64)}")
            runCatching {
                val store = SyncStore(context)
                widgetCounts(today.toString()) { store.rows(it) }
            }.getOrNull()?.let {
                views.setTextViewText(R.id.updates_outfit, if (it.worn == 0) "今日穿搭" else "已穿 ${it.worn} 件")
                views.setTextViewText(R.id.updates_read, "共读 ${it.reading} 次")
                views.setTextViewText(R.id.updates_wash, "待洗 ${it.wash} 件")
            }
            fun link(id: Int, route: String) {
                val intent = Intent(context, MainActivity::class.java).putExtra("route", route)
                    .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                views.setOnClickPendingIntent(id, PendingIntent.getActivity(context, id, intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            }
            link(R.id.updates_weather, "today")
            link(R.id.updates_outfit, "tryon")
            link(R.id.updates_read, "books")
            link(R.id.updates_wash, "garments")
            link(R.id.updates_camera, "capture/garments")
            link(R.id.updates_book, "capture/books")
            link(R.id.updates_cost, "costs")
            manager.updateAppWidget(ids, views)
        }
    }
}
