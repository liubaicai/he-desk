#!/usr/bin/env python3
"""Build original he-desk UI vectors using only the Python standard library.

Run: python3 scripts/build_vector_icons.py [--check]
Only writes public/assets/{icons,brand} and assets/resources/icons-manifest.json.
Geometry is explicit per pictogram, not font glyphs or renamed generic symbols.
"""
from __future__ import annotations
import argparse
import hashlib
import html
import json
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
NS = 'http://www.w3.org/2000/svg'
PALETTE = {'cream':'#FFF9F2','oak':'#DFC5A4','blue':'#477C94','pink':'#E7B2AC','ink':'#293640'}


def path(d, **attrs):
    return '<path d="' + d + '"' + ''.join(f' {k.replace("_", "-")}="{v}"' for k,v in attrs.items()) + '/>'


def circle(x,y,r,**attrs):
    return f'<circle cx="{x}" cy="{y}" r="{r}"' + ''.join(f' {k.replace("_", "-")}="{v}"' for k,v in attrs.items()) + '/>'


def rect(x,y,w,h,r=0):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/>'


# id | Chinese accessible label | actual geometry. Related states deliberately share
# a silhouette; distinct concepts have independently drawn primitives.
ICONS = []
def add(category, ident, label, geometry):
    ICONS.append(dict(id=ident, label=label, category=category, geometry=geometry))


def define_icons():
    navigation = [
        ('today','今日小屋',path('M3 11 12 3 21 11M5 10v10h14V10M9 20v-6h6v6'),path('M5 10 12 4 19 10v10H5Z',fill='currentColor',fill_opacity='.16')),
        ('wardrobe','衣柜',rect(4,3,16,17,2)+path('M12 3v17M8 10v3M16 10v3M6 20v1M18 20v1'),rect(5,4,6,15,1).replace('/>',' fill="currentColor" fill-opacity=".2"/>')),
        ('bookshelf','书架',path('M3 4v17M21 4v17M3 12h18M3 20h18M6 4v8M10 3v9M14 5l3 7M7 15v5M11 14v6M16 15v5'),path('M4 13h16v6H4Z',fill='currentColor',fill_opacity='.16')),
        ('growth','成长树',path('M12 21v-9M12 16 8 12M12 13l4-4M7 14a4 4 0 0 1-2-7 4 4 0 0 1 7-4 4 4 0 0 1 7 4 4 4 0 0 1-2 7M8 21h8'),path('M7 14a4 4 0 0 1-2-7 4 4 0 0 1 7-4 4 4 0 0 1 7 4 4 4 0 0 1-2 7Z',fill='currentColor',fill_opacity='.16')),
        ('spending','花费',rect(3,5,18,15,3)+path('M3 9h18M17 13h4v4h-4a2 2 0 0 1 0-4ZM6 5V3h12'),path('M4 10h12v9H4Z',fill='currentColor',fill_opacity='.16')),
    ]
    for ident,label,outline,active in navigation:
        add('navigation',f'nav-{ident}-outline',label+'·未选中',outline)
        add('navigation',f'nav-{ident}-active',label+'·已选中',active+outline)

    common = [
        ('add','新增',path('M12 4v16M4 12h16')),
        ('remove','移除',path('M4 12h16')),
        ('edit','编辑',path('m14 5 5 5M4 20l5-1L20 8a2 2 0 0 0-5-5L4 14Z')),
        ('delete','删除',path('M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7')),
        ('search','搜索',circle(10,10,6)+path('m15 15 6 6')),
        ('back','返回',path('m14 5-7 7 7 7M7 12h14')),
        ('forward','前往',path('m10 5 7 7-7 7M3 12h14')),
        ('close','关闭',path('m5 5 14 14M19 5 5 19')),
        ('check','确认',path('m4 12 5 5L20 6')),
        ('chevron-down','展开',path('m5 9 7 7 7-7')),
        ('chevron-up','收起',path('m5 15 7-7 7 7')),
        ('chevron-right','更多详情',path('m9 5 7 7-7 7')),
        ('filter','筛选',path('M3 4h18l-7 8v7l-4 2v-9Z')),
        ('sort','排序',path('M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4')),
        ('list','列表',path('M8 5h13M8 12h13M8 19h13')+circle(3,5,.5)+circle(3,12,.5)+circle(3,19,.5)),
        ('grid','网格',rect(3,3,7,7,1.5)+rect(14,3,7,7,1.5)+rect(3,14,7,7,1.5)+rect(14,14,7,7,1.5)),
        ('more','更多操作',circle(5,12,1,fill='currentColor')+circle(12,12,1,fill='currentColor')+circle(19,12,1,fill='currentColor')),
        ('save','保存',path('M4 3h13l4 4v14H3V3ZM7 3v6h10V3M7 21v-8h10v8')),
        ('copy','复制',rect(8,8,13,13,2)+path('M16 4V3H3v13h1')),
        ('undo','撤销',path('M3 10h11a6 6 0 0 1 0 12M3 10l5-5M3 10l5 5')),
        ('redo','重做',path('M21 10H10a6 6 0 0 0 0 12M21 10l-5-5M21 10l-5 5')),
        ('refresh','刷新',path('M20 8a8 8 0 0 0-14-3L3 8m0-5v5h5M4 16a8 8 0 0 0 14 3l3-3m0 5v-5h-5')),
        ('share','分享',circle(18,4,2)+circle(5,12,2)+circle(18,20,2)+path('m7 11 9-6M7 13l9 6')),
        ('link','关联',path('m10 8 3-3a4 4 0 0 1 6 6l-3 3M14 16l-3 3a4 4 0 0 1-6-6l3-3M8 16l8-8')),
        ('calendar','日期',rect(3,5,18,16,2)+path('M7 3v4M17 3v4M3 10h18M7 14h2M15 14h2M7 18h2')),
        ('clock','时间',circle(12,12,9)+path('M12 6v6l4 3')),
        ('info','说明',circle(12,12,9)+path('M12 11v6')+circle(12,7,.5,fill='currentColor')),
        ('help','帮助',circle(12,12,9)+path('M9 8a3 3 0 0 1 6 0c0 2-3 2-3 5')+circle(12,17,.5,fill='currentColor')),
        ('warning','注意',path('M12 3 2 21h20ZM12 9v5')+circle(12,18,.5,fill='currentColor')),
        ('favorite','喜欢',path('M12 21 3 12a5 5 0 0 1 9-7 5 5 0 0 1 9 7Z')),
        ('bookmark','收藏',path('M6 3h12v18l-6-4-6 4Z')),
        ('eye','查看',path('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z')+circle(12,12,3)),
        ('eye-off','隐藏',path('m3 3 18 18M9 5c7-2 13 7 13 7l-3 4M6 6l-4 6s4 7 10 7l3-1M10 10a3 3 0 0 0 4 4')),
        ('select-all','多选',rect(3,3,18,18,3)+path('m7 12 3 3 7-7')),
        ('location','城市位置',path('M19 9c0 6-7 12-7 12S5 15 5 9a7 7 0 0 1 14 0Z')+circle(12,9,2)),
        ('offline','离线',path('m3 3 18 18M2 8l3-2M9 4c5-1 9 1 13 4M5 12l3-2M13 9l6 3M8 16l3-2M12 20h0')),
    ]
    for ident,label,geo in common: add('actions',ident,label,geo)

    captures = [
        ('camera','拍照',path('M3 7h4l2-3h6l2 3h4v14H3Z')+circle(12,13,4)),
        ('upload','上传',path('M12 16V3m-5 5 5-5 5 5M3 16v5h18v-5')),
        ('download','下载',path('M12 3v14m-5-5 5 5 5-5M3 17v4h18v-4')),
        ('scan','扫码',path('M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M3 12h18M7 7v2M11 6v3M15 7v2M18 6v3M7 15v3M11 15v2M15 15v3M18 15v2')),
        ('image','相册图片',rect(3,3,18,18,2)+circle(8,8,2)+path('m3 18 6-6 4 4 3-3 5 5')),
        ('crop','裁切',path('M7 3v14h14M3 7h14v14M3 21 21 3')),
        ('flip','正背切换',path('M12 3v18M3 7h5v10H3ZM16 7h5l-5 10ZM4 3h3M17 21h3')),
        ('recognize','识别建议',path('M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M12 7l1.5 3.5L17 12l-3.5 1.5L12 17l-1.5-3.5L7 12l3.5-1.5Z')),
        ('ruler','测量',path('m3 16 13-13 5 5L8 21ZM7 12l2 2M10 9l3 3M13 6l2 2')),
        ('tag','标签',path('M3 3h9l9 9-9 9-9-9Z')+circle(8,8,1.5)),
    ]
    for ident,label,geo in captures:add('capture',ident,label,geo)

    cloud=path('M6 17a4 4 0 0 1-1-8 6 6 0 0 1 11-2 5 5 0 0 1 2 10Z')
    weather=[
        ('sun','晴',circle(12,12,4)+path('M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1')),
        ('partly-cloudy','多云',circle(8,7,3)+path('M8 1v1M2 7h1M3 2l1 1M13 2l-1 1M6 20a4 4 0 0 1 0-8 5 5 0 0 1 10-1 4.5 4.5 0 0 1 1 9Z')),
        ('cloud','阴',cloud),
        ('rain','雨',path('M6 14a4 4 0 0 1-1-8 6 6 0 0 1 11-1 5 5 0 0 1 2 9M7 17l-1 4M12 17l-1 4M17 17l-1 4')),
        ('snow','雪',path('M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4M17 19l-1-4 4-1M4 14l4 1-1 4M17 5l-1 4 4 1')),
        ('wind','风',path('M3 8h12a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M3 16h7a3 3 0 1 1-3 3')),
        ('storm','雷雨',path('M6 14a4 4 0 0 1-1-8 6 6 0 0 1 11-1 5 5 0 0 1 2 9M12 11l-4 6h5l-2 5 6-8h-5Z')),
        ('thermometer','温度',path('M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0ZM12 7v11M18 6h3M18 10h2')),
        ('umbrella','雨具',path('M2 12a10 10 0 0 1 20 0ZM12 2v16a3 3 0 0 0 6 0M7 12c0-5 2-9 5-10 3 1 5 5 5 10')),
    ]
    for ident,label,geo in weather:add('weather',ident,label,geo)

    clothes=[
        ('top','上衣',path('m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4c-1 3-7 3-8 0Z')),
        ('trousers','裤子',path('M6 3h12l2 18h-6l-2-11-2 11H4ZM6 7h12')),
        ('skirt','半身裙',path('M8 3h8l5 18H3ZM7 7h10M10 11l-1 7M14 11l1 7')),
        ('dress','连衣裙',path('M8 3h2v3h4V3h2l1 6-2 3 6 9H3l6-9-2-3ZM9 12h6')),
        ('onesie','连体衣',path('m8 3-5 3 2 5 3-2v5l-2 5 4 3 2-4 2 4 4-3-2-5V9l3 2 2-5-5-3c-1 3-7 3-8 0Z')),
        ('coat','外套',path('m8 3-5 4-1 10 4 1 1-7v10h10V11l1 7 4-1-1-10-5-4-4 4ZM8 3l1 7 3-3 3 3 1-7M12 7v14')),
        ('base-layer','内搭',path('M7 3h3a2 2 0 0 0 4 0h3v6l2 12H5L7 9Z')),
        ('socks','袜子',path('M10 3h8v12l-6 6a4 4 0 0 1-6-6l4-4ZM10 7h8M10 11l4 4')),
        ('shoes','鞋子',path('M3 8h5l2 5 9 3c2 0 2 2 2 5H3ZM3 17h7M13 14l-1 3M17 15l-1 3')),
        ('hat','帽子',path('M5 15V9a7 7 0 0 1 14 0v6M2 15c5 3 15 3 20 0M5 11h14')),
        ('accessory','配饰围巾',path('M4 4c4 3 12 3 16 0v6c-5 3-11 3-16 0ZM9 12v9h5v-9M9 18h5M14 12l4 8 3-2-4-7')),
        ('hanger','衣架',path('M9 6a3 3 0 1 1 5 2l-2 2v2L2 18v3h20v-3l-10-6')),
        ('laundry','待洗',path('M3 8h18l-2 13H5ZM6 3l2 5M18 3l-2 5M8 12v5M12 12v5M16 12v5')),
        ('drying','晾晒',path('M2 5h20M5 5v4l-2 2 3 3 2-1v8h8v-8l2 1 3-3-2-2V5M9 5v3h6V5')),
    ]
    for ident,label,geo in clothes:add('clothing',ident,label,geo)

    growth=[
        ('language','语言交流',path('M3 3h18v13H9l-6 5ZM7 7h10M7 11h6')),
        ('discovery','认知探索',circle(9,9,6)+path('m14 14 7 7M6 9h6M9 6v6')),
        ('social','情绪社交',circle(8,8,3)+circle(18,9,2)+path('M2 21v-3a6 6 0 0 1 12 0v3M16 15a5 5 0 0 1 6 5M5 18h6')),
        ('movement','感官动作',path('M8 20c-5-1-5-6-3-9l2 2V6a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-3a1.5 1.5 0 0 1 3 0v5c0 4-3 6-7 6Z')),
        ('habits','生活习惯',path('M5 3v7M2 3v4a3 3 0 0 0 6 0V3M5 10v11M18 3c-4 4-4 8 0 9v9M18 3v9')),
        ('rhythm','艺术节奏',path('M9 17V5l11-2v12M9 8l11-2')+circle(6,18,3)+circle(17,16,3)),
    ]
    for ident,label,geo in growth:add('growth-theme',ident,label,geo)

    reading=[
        ('book-open','共读',path('M12 5c-3-2-6-2-10-1v16c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1ZM12 5v16M5 8h4M15 8h4')),
        ('book-closed','单册图书',path('M6 3h14v18H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM6 3v14M3 18c0-1 2-2 3-2h14M10 7h6')),
        ('book-set','套装图书',rect(3,6,5,15,1)+rect(8,4,5,17,1)+path('m15 3 5-1 3 18-5 1ZM4 17h3M9 17h3')),
        ('compare','内容比较',path('M10 3H3v18h7M14 3h7v18h-7M8 8l-3 4 3 4M16 8l3 4-3 4M5 12h14')),
        ('duplicate','重复提示',rect(3,3,12,15,2)+path('M18 6h3v15H9v-1M7 7h4M7 11h4')),
        ('borrow','借出借入',path('M4 4h11v7M4 4v16h11v-3M8 8h3M12 14h10m-3-3 3 3-3 3')),
        ('return-book','归还图书',path('M4 4h11v7M4 4v16h11v-3M8 8h3M22 14H12m3-3-3 3 3 3')),
        ('sparkle','推荐',path('m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3ZM20 2v4M18 4h4')),
        ('leaf','接触过',path('M4 20C1 9 7 3 21 3c0 13-6 18-17 17ZM4 20 16 8M9 15v-5M9 15h5')),
        ('timeline','时间线',path('M6 2v4M6 10v4M6 18v4M12 8h9M12 16h6')+circle(6,8,2)+circle(6,16,2)),
        ('observation','家长观察',path('M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6ZM12 9v6M9 12h6')),
    ]
    for ident,label,geo in reading:add('reading',ident,label,geo)

    system=[
        ('settings','设置',path('m9 3-1 3-3 1 1 3-2 2 2 2-1 3 3 1 1 3h6l1-3 3-1-1-3 2-2-2-2 1-3-3-1-1-3Z')+circle(12,12,3)),
        ('sliders','偏好',path('M3 6h6M13 6h8M3 18h10M17 18h4')+circle(11,6,2)+circle(15,18,2)),
        ('lock','锁定',rect(4,10,16,11,2)+path('M7 10V7a5 5 0 0 1 10 0v3M12 14v3')),
        ('unlock','解锁',rect(4,10,16,11,2)+path('M7 10V7a5 5 0 0 1 9-3M12 14v3')),
        ('shield','隐私保护',path('M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6ZM8 12l3 3 5-6')),
        ('permission','权限角色',circle(8,8,4)+path('M2 21v-3a6 6 0 0 1 9-5M17 11l5 2v4c0 2-5 5-5 5s-5-3-5-5v-4Z')),
        ('user','家长账号',circle(12,7,4)+path('M3 21v-3a9 9 0 0 1 18 0v3')),
        ('baby','宝宝资料',circle(12,12,9)+path('M10 3c4 0 4 4 1 4M8 15c2 3 6 3 8 0')+circle(8,11,.5,fill='currentColor')+circle(16,11,.5,fill='currentColor')),
        ('family','家庭成员',circle(6,7,3)+circle(18,7,3)+circle(12,13,2)+path('M1 20v-5a5 5 0 0 1 7-4M23 20v-5a5 5 0 0 0-7-4M8 22v-3a4 4 0 0 1 8 0v3')),
        ('invite','邀请成员',circle(8,7,4)+path('M2 21v-4a6 6 0 0 1 12 0M18 8v8M14 12h8')),
        ('mail','邮箱验证码',rect(2,4,20,16,2)+path('m2 5 10 8L22 5')),
        ('logout','退出登录',path('M10 3H3v18h7M9 12h13m-5-5 5 5-5 5')),
        ('device','会话设备',rect(6,2,12,20,3)+path('M10 5h4M11 19h2')),
        ('notification','提醒',path('M5 16V9a7 7 0 0 1 14 0v7l2 3H3ZM9 21h6M12 2v1')),
        ('snooze','暂缓提醒',path('M5 16V9a7 7 0 0 1 11-6M5 16l-2 3h9M9 21h3M16 8h6l-6 8h6')),
        ('task','后台任务',rect(3,3,18,18,2)+path('m6 8 1 1 2-3M12 7h5m-11 9 1 1 2-3M12 15h5')),
        ('progress','处理中',path('M12 3a9 9 0 1 1-9 9M12 3v9l6 3')+circle(5,5,.7,fill='currentColor')),
        ('pause','暂停',rect(5,3,4,18,1)+rect(15,3,4,18,1)),
        ('play','继续',path('m7 3 14 9-14 9Z')),
        ('archive','归档',rect(3,3,18,5,1)+path('M5 8v13h14V8M9 12h6')),
        ('restore','恢复',path('M3 9h7M3 9V2M3 9a9 9 0 1 1-1 7M12 8v5l4 2')),
        ('database','数据',path('M3 6v12c0 4 18 4 18 0V6M3 12c0 4 18 4 18 0')+'<ellipse cx="12" cy="6" rx="9" ry="4"/>'),
        ('backup','备份',path('M6 17a4 4 0 0 1-1-8 6 6 0 0 1 11-2 5 5 0 0 1 3 9M12 21V11m-4 4 4-4 4 4')),
        ('folder','草稿箱',path('M2 5h8l2 3h10v13H2Z')),
        ('accessibility','无障碍',circle(12,4,2)+path('M3 9h18M12 8v7m-5 7 5-7 5 7M8 9v5M16 9v5')),
    ]
    for ident,label,geo in system:add('system',ident,label,geo)

    finance=[
        ('money','金额',circle(12,12,9)+path('m8 7 4 5 4-5M8 12h8M8 16h8M12 12v8')),
        ('gift','礼物',rect(2,8,20,5,1)+path('M4 13v8h16v-8M12 8v13M12 8C1 8 4-2 10 4ZM12 8c11 0 8-10 2-4Z')),
        ('refund','退款',path('M9 4H3v6M3 4l6 6M3 4h11a8 8 0 1 1-7 12M12 10v6m-2-4h4')),
        ('receipt','购买凭据',path('M5 2l3 2 4-2 4 2 3-2v20l-3-2-4 2-4-2-3 2ZM9 7h6M9 11h6M9 16h2M15 16h0')),
        ('chart','花费统计',path('M3 3v18h18M7 17v-6M12 17V6M17 17v-9')),
        ('price-unknown','价格待补',path('M3 3h10l8 8-10 10-8-8Z')+circle(7,7,1)+path('M11 10a2 2 0 0 1 4 0c0 2-2 1-2 3M13 16h0')),
        ('split','金额分摊',path('M12 3v6M5 21v-5a7 7 0 0 1 7-7 7 7 0 0 1 7 7v5M2 18l3 3 3-3M16 18l3 3 3-3')),
        ('wallet','账户余额',rect(2,5,20,16,3)+path('M4 5V2h14v3M22 11h-7v5h7')+circle(18,13.5,.5,fill='currentColor')),
    ]
    for ident,label,geo in finance:add('finance',ident,label,geo)

    models=[
        ('cube','三维模型',path('m12 2 10 5v10l-10 5-10-5V7ZM2 7l10 5 10-5M12 12v10M7 4.5l10 5v5')),
        ('rotate','旋转视角',path('M4 10c-5 7 4 12 12 9l5-2M21 17v5M21 17h-5M8 5l4-2 4 2v8l-4 2-4-2ZM8 5l4 2 4-2M12 7v8')),
        ('layers','版本管理',path('m12 3 10 5-10 5-10-5ZM2 13l10 5 10-5M2 18l10 5 10-5')),
        ('fit','适配检查',path('M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M7 12l3 3 7-7')),
        ('material','材质纹理',rect(3,3,18,18,2)+path('M3 9h18M3 15h18M9 3v18M15 3v18M3 3l18 18')),
        ('stage','试穿舞台',path('M3 17v3c0 3 18 3 18 0v-3M7 17h10M12 13V6M8 9l4-3 4 3M9 16l3-3 3 3')+'<ellipse cx="12" cy="17" rx="9" ry="3"/>'+circle(12,3,2)),
    ]
    for ident,label,geo in models:add('model',ident,label,geo)


# Every product template receives an explicit, meaningful icon selection.
PAGE_ICONS = {
'M01':'nav-today-outline sun camera notification book-open', 'M02':'stage rotate cube hanger',
'M03':'nav-bookshelf-outline book-open search scan', 'M04':'nav-growth-outline leaf language discovery social movement habits rhythm',
'M05':'nav-spending-outline chart refund price-unknown', 'M06':'mail lock user', 'M07':'nav-today-outline baby location',
'M08':'nav-wardrobe-outline hanger top trousers dress', 'M09':'list filter select-all laundry', 'M10':'camera upload flip tag',
'M11':'edit recognize ruler save', 'M12':'hanger flip laundry tag', 'M13':'task progress pause refresh',
'M14':'bookmark grid hanger', 'M15':'hanger add remove save', 'M16':'hanger favorite edit', 'M17':'calendar thermometer laundry timeline',
'M18':'sun partly-cloudy cloud rain snow wind storm location thermometer', 'M19':'notification snooze laundry ruler',
'M20':'list filter book-set borrow', 'M21':'camera scan image upload', 'M22':'book-closed duplicate check',
'M23':'edit book-closed gift save', 'M24':'book-open favorite borrow return-book', 'M25':'book-set link add',
'M26':'search scan duplicate warning', 'M27':'compare book-open info', 'M28':'sparkle book-open favorite',
'M29':'timeline calendar book-open', 'M30':'book-open clock edit favorite', 'M31':'leaf observation link',
'M32':'observation camera calendar', 'M33':'timeline leaf image', 'M34':'receipt filter refund', 'M35':'receipt money gift calendar',
'M36':'receipt refund edit', 'M37':'price-unknown money split', 'M38':'settings baby family shield',
'M39':'baby ruler calendar', 'M40':'baby cube layers', 'M41':'family invite permission', 'M42':'invite check mail',
'M43':'sliders thermometer notification accessibility', 'M44':'shield lock permission eye-off', 'M45':'database backup download restore',
'M46':'image cube delete', 'M47':'task progress filter', 'M48':'archive restore delete', 'M49':'user mail device logout',
'M50':'help info book-open', 'M51':'warning offline lock back', 'M52':'folder edit camera',
'M53':'bookmark book-closed gift', 'M54':'book-closed compare sparkle', 'M55':'cube material fit layers check',
}


def svg(body, label, viewbox='0 0 24 24', monochrome=True):
    attrs = ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' if monochrome else ''
    return f'<svg xmlns="{NS}" viewBox="{viewbox}" role="img" aria-label="{html.escape(label, quote=True)}"{attrs}>\n<title>{html.escape(label)}</title>\n{body}\n</svg>\n'


def whale_house(dark=False, mono=False):
    """Original symbol: open gabled room sheltering a smiling whale with a tail."""
    blue = 'currentColor' if mono else (PALETTE['cream'] if dark else PALETTE['blue'])
    accent = 'currentColor' if mono else PALETTE['pink']
    eye = PALETTE['ink'] if dark else PALETTE['cream']
    roof = path('M20 61 64 25 108 61M29 54v48h70V54',fill='none',stroke=blue,stroke_width='6',stroke_linecap='round',stroke_linejoin='round')
    whale = path('M35 73c0-13 14-22 29-18 12 3 16 13 22 15 1-10 8-16 17-13-1 11-6 16-13 18-3 15-15 23-31 20-15-2-24-10-24-22Z',fill=blue)
    fin = path('M60 80c2 11 12 13 18 5-7 0-12-2-18-5Z',fill=accent)
    face = circle(48,70,2.7,fill=eye) + path('M42 80c4 4 9 5 14 3',fill='none',stroke=eye,stroke_width='2.5',stroke_linecap='round')
    window = rect(59,40,10,8,2).replace('/>',f' fill="{accent}"/>')
    return roof+window+whale+fin+face


def brands():
    out=[]
    for dark in (False,True):
        suffix='dark' if dark else 'light'
        out.append((f'mark-{suffix}',f'鲸鱼小屋符号·{suffix}', '0 0 128 128', whale_house(dark),False, f'透明背景纯符号；用于{"深色#293640" if dark else "浅色#FFF9F2"}表面，不依赖字体'))
        for lang,label in [('zh','小鲸成长屋'),('en','Little Whale Home')]:
            color=PALETTE['cream'] if dark else PALETTE['ink']
            family='"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif' if lang=='zh' else 'Inter, system-ui, sans-serif'
            text=f'<text x="145" y="79" fill="{color}" font-family="{html.escape(family,quote=True)}" font-size="42" font-weight="650" letter-spacing="1">{label}</text>'
            width=440 if lang=='zh' else 610
            out.append((f'wordmark-{lang}-{suffix}',f'{label}横版·{suffix}',f'0 0 {width} 128',whale_house(dark)+text,True,'横版标志；font dependent，部署需提供授权字体或由设计师转曲；纯符号版本不依赖字体'))
    out.append(('favicon','鲸鱼小屋网站图标','0 0 64 64',f'<rect width="64" height="64" rx="14" fill="{PALETTE["cream"]}"/><g transform="scale(.5)">{whale_house()}</g>',False,'浏览器favicon SVG；无需字体'))
    out.append(('app-icon-maskable','鲸鱼小屋可遮罩应用图标','0 0 512 512',f'<rect width="512" height="512" fill="{PALETTE["cream"]}"/><circle cx="256" cy="256" r="170" fill="{PALETTE["oak"]}"/><g transform="translate(96 96) scale(2.5)">{whale_house()}</g>',False,'maskable应用图标；全画布不透明背景，关键内容位于中心80%直径安全圆内；可栅格化为192/512 PNG'))
    return out


def validate_xml(text, icon=False):
    node=ET.fromstring(text)
    assert node.tag == f'{{{NS}}}svg'
    forbidden={'script','foreignObject','image','use','style','animate','set'}
    for el in node.iter():
        assert el.tag.split('}')[-1] not in forbidden
        for key,value in el.attrib.items():
            assert not key.lower().startswith('on')
            assert 'href' not in key and 'url(' not in value.lower()
    if icon:
        assert node.attrib['viewBox']=='0 0 24 24'
        assert node.attrib['stroke']=='currentColor'
        assert node.attrib['stroke-width']=='2'
        assert node.attrib['stroke-linecap']=='round' and node.attrib['stroke-linejoin']=='round'
        assert not any(el.tag.endswith('}text') for el in node.iter())
    return node


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check',action='store_true',help='Validate determinism and every SVG without writing')
    args=parser.parse_args()
    define_icons()
    pages=json.loads((ROOT/'docs/mobile-pages.json').read_text())['pages']
    assert len(pages)==55 and {p['id'] for p in pages}==set(PAGE_ICONS)
    ids={icon['id'] for icon in ICONS}
    assert len(ids)==len(ICONS) and len(ICONS)>=90
    assert len({i['geometry'] for i in ICONS})==len(ICONS), 'Accidentally duplicated icon geometry'
    for names in PAGE_ICONS.values(): assert set(names.split()) <= ids
    outputs={}; assets=[]
    for i in ICONS:
        dest=f'public/assets/icons/{i["id"]}.svg'
        content=svg(i['geometry'],i['label']); validate_xml(content,True)
        outputs[dest]=content
        used=[pid for pid,names in PAGE_ICONS.items() if i['id'] in names.split()]
        if i['id'].endswith('-active'):
            used=[pid for pid,names in PAGE_ICONS.items() if i['id'].replace('-active','-outline') in names.split()]
        assets.append(dict(id=i['id'],path=dest,category=i['category'],label=i['label'],viewBox='0 0 24 24',currentColor=True,usage=f'{i["label"]}操作、分类或状态；24px显示；推荐inline SVG继承CSS color，外链img不能继承父元素currentColor；按钮触控区域至少44px',pages=used,fontDependent=False,sha256=hashlib.sha256(content.encode()).hexdigest()))
    for ident,label,box,body,font,usage in brands():
        dest=f'public/assets/brand/{ident}.svg'; content=svg(body,label,box,False)
        validate_xml(content); outputs[dest]=content
        asset=dict(id='brand-'+ident,path=dest,category='brand',label=label,viewBox=box,currentColor=False,usage=usage,fontDependent=font,sha256=hashlib.sha256(content.encode()).hexdigest())
        if ident=='app-icon-maskable':asset['safeZone']={'center':[256,256],'diameter':409.6,'essentialContentRadiusMax':170,'backgroundOpaque':True}
        assets.append(asset)
    # Self-contained local review sheet is kept inside the owned brand directory.
    # For SVG loaded as img, monochrome defaults to black; inline previews demonstrate palette inheritance.
    cards=''.join(f'<figure>{outputs[a["path"]]}<figcaption>{html.escape(a["id"])}</figcaption></figure>' for a in assets if a['category']!='brand')
    brand_cards=''.join(f'<figure class="brand {"dark" if a["id"].endswith("-dark") else ""}">{outputs[a["path"]]}<figcaption>{html.escape(a["id"])}</figcaption></figure>' for a in assets if a['category']=='brand')
    outputs['public/assets/brand/vector-preview.html']='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>he-desk SVG资源预览</title><style>body{margin:0;padding:32px;background:#FFF9F2;color:#293640;font:14px system-ui}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(135px,1fr));gap:12px}figure{margin:0;padding:20px 8px;text-align:center;border:1px solid #DFC5A4;border-radius:16px;background:#fffdf9;color:#477C94}figure svg{width:32px;height:32px}figcaption{font-size:11px;overflow-wrap:anywhere;margin-top:12px}section{display:flex;flex-wrap:wrap;gap:16px;margin-bottom:24px}.brand{width:280px}.brand svg{width:100%;height:112px}.dark{background:#293640;color:#FFF9F2}</style><h1>小鲸成长屋 · 原创矢量资源</h1><p>24×24 · 2px圆头线条 · currentColor。仅品牌字标依赖字体；普通图标与纯符号不依赖字体。</p><section>'+brand_cards+'</section><main>'+cards+'</main></html>\n'
    manifest={'schemaVersion':'1.0','product':'he-desk','generator':'scripts/build_vector_icons.py','palette':PALETTE,'counts':{'icons':len(ICONS),'brand':len(brands()),'svg':len(assets),'pages':len(pages)},'preview':'public/assets/brand/vector-preview.html','notes':['原创手绘几何，不含字体图标、emoji、脚本、外部引用。','普通SVG以inline方式继承currentColor；装饰图标由宿主aria-hidden，纯图标按钮应有可访问名称。','导航active采用相同轮廓加半透明填充，须同时由宿主提供aria-current。','中文和英文字标保留text，fontDependent=true；品牌名暂定，非第三方商标授权声明。','maskable SVG关键图形位于直径80%中心安全圆，PNG栅格化由集成方处理。'],'assets':assets,'pageCoverage':[{'pageId':p['id'],'name':p['name'],'routes':p['routes'],'icons':PAGE_ICONS[p['id']].split()} for p in pages]}
    outputs['assets/resources/icons-manifest.json']=json.dumps(manifest,ensure_ascii=False,indent=2)+'\n'
    for rel,content in outputs.items():
        target=ROOT/rel
        if args.check:
            assert target.is_file() and target.read_text()==content, f'Stale or missing: {rel}'
            if target.suffix=='.svg':validate_xml(target.read_text(),'/icons/' in rel)
        else:
            target.parent.mkdir(parents=True,exist_ok=True); target.write_text(content)
    print(f'PASS: {len(ICONS)} independent UI SVG icons + {len(brands())} brand SVGs; all 55 page mappings; XML/safety/currentColor/geometry uniqueness; {"reproducible output verified" if args.check else "resources generated"}')


if __name__=='__main__':main()
