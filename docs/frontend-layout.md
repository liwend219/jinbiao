# 前台布局

参考 https://www.whzbtbxt.cn/whebd/wz/ 的城市横幅、通栏导航、图文资讯与通知并列、快捷入口和分类公告清单。保留本项目七个主栏目，不使用参考站的品牌、真实公告和联系方式。

首页、列表、详情、搜索、公司概况、资质和联系信息均接入持久化内容接口，数据接入方式与发布规则见 [cms.md](cms.md)。新数据库不预置内容，全部内容通过后台维护，栏目为空时展示空状态。

通用示意图位于 `apps/web/public/images/`，不代表真实企业项目。来源：

- city-panorama.jpg：https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b
- architecture.jpg：https://images.unsplash.com/photo-1486406146926-c627a92ad1ab

正式内容可通过后台上传企业自有图片替换。

招标信息为统一主栏目，桌面端悬浮展开四类子菜单；手机端点击展开，键盘支持向下箭头打开及 Escape 关闭。列表、侧栏、首页公告区、搜索与详情统一使用四类分类。
