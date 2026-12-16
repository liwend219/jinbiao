<script setup lang="ts">
import { tenderTypes, tenderHref, type TenderType } from '@jinbiao/shared'
const { getArticles, settings, enabled, categoryEnabled, pathEnabled } = await usePortal()
useSeoMeta({ title: () => `首页 · ${settings.value.siteName}` })
const newsTabs = computed(() => [{ key: 'news', title: '新闻公告' }, { key: 'updates', title: '最新消息' }, { key: 'company-news', title: '公司动态' }].filter(tab => categoryEnabled(tab.key)))
const activeNews = ref('news')
watch(newsTabs, tabs => { if (!tabs.some(tab => tab.key === activeNews.value)) activeNews.value = tabs[0]?.key || '' }, { immediate: true })
const notices = computed(() => getArticles(activeNews.value).slice(0, 5))
const slides = computed(() => getArticles('company-news').filter(item => item.image).slice(0, 3))
const headline = computed(() => getArticles('updates')[0])
const currentSlide = ref(0)
watch(() => slides.value.length, count => { if (currentSlide.value >= count) currentSlide.value = 0 })
const slide = computed(() => slides.value[currentSlide.value] || slides.value[0])
const moveSlide = (step: number) => { if (slides.value.length) currentSlide.value = (currentSlide.value + step + slides.value.length) % slides.value.length }
const activeTrading = ref<TenderType>('招标公告')
const activeScope = ref('全部')
const tradingTabs = computed(() => tenderTypes.filter(type => enabled(`tender.${type}`)))
watch(tradingTabs, tabs => { if (!tabs.includes(activeTrading.value) && tabs[0]) activeTrading.value = tabs[0] }, { immediate: true })
const tradingItems = computed(() => getArticles('tenders').filter(item => item.type === activeTrading.value).filter(item => !enabled('content.scope') || activeScope.value === '全部' || item.scope === activeScope.value).slice(0, 7))
const tradingLink = computed(() => tenderHref(activeTrading.value))
const shortcuts = computed(() => [{ to: '/tenders', title: '招标信息', icon: 'file', text: '查阅项目公告' }, { to: tenderHref('中标结果公告'), title: '中标结果公告', icon: 'building', text: '查阅中标结果' }, { to: '/qualifications', title: '公司资质', icon: 'shield', text: '了解企业资质' }, { to: '/contact', title: '联系我们', icon: 'phone', text: '获取联系信息' }].filter(item => pathEnabled(item.to)))
const showCarousel = computed(() => enabled('home.carousel') && categoryEnabled('company-news') && enabled('content.image'))
const showNews = computed(() => enabled('home.news') && newsTabs.value.length > 0)
const showShortcuts = computed(() => enabled('home.shortcuts') && shortcuts.value.length > 0)
const topCount = computed(() => Number(showCarousel.value) + Number(showNews.value) + Number(showShortcuts.value))
const showTrading = computed(() => enabled('home.tenders') && categoryEnabled('tenders'))
const showPolicy = computed(() => enabled('home.policies') && categoryEnabled('policies'))
const showCompany = computed(() => enabled('home.company') && categoryEnabled('company'))
const showSidebar = computed(() => showPolicy.value || showCompany.value)
</script>
<template>
  <div class="home-page">
    <h1 class="sr-only">企业资讯与招标采购信息</h1>
    <div v-if="enabled('home.headline') && headline" class="headline-strip"><span class="headline-label"><SiteIcon name="bell" :size="17" />最新消息</span><NuxtLink :to="`/updates/${headline.id}`">{{ headline.title || '查看详情' }}</NuxtLink><NuxtLink class="headline-more" :to="`/updates/${headline.id}`">查看详情<SiteIcon name="chevron" :size="14" /></NuxtLink></div>
    <div v-if="topCount" class="home-top-grid" :class="{ 'has-one': topCount === 1, 'has-two': topCount === 2 }">
      <template v-if="showCarousel">
        <section v-if="slide" class="news-feature" aria-label="公司动态精选"><img :src="slide.image" :alt="slide.title" width="600" height="420" fetchpriority="high"><div class="feature-shade" /><div class="feature-top"><span>企业视点</span><span class="slide-count">{{ String(currentSlide + 1).padStart(2, '0') }} / {{ String(slides.length).padStart(2, '0') }}</span></div><div class="feature-caption"><NuxtLink :to="`/${slide.category}/${slide.id}`"><h2>{{ slide.title || '查看详情' }}</h2><p>以专业服务，连接每一份信任</p></NuxtLink><div class="feature-controls"><div class="slide-dots"><button v-for="(_, i) in slides" :key="i" :class="{ active: currentSlide === i }" type="button" :aria-label="`查看第 ${i + 1} 条动态`" :aria-pressed="currentSlide === i" @click="currentSlide = i"><span /></button></div><div class="slide-arrows"><button type="button" aria-label="上一条动态" @click="moveSlide(-1)"><SiteIcon name="left" :size="16" /></button><button type="button" aria-label="下一条动态" @click="moveSlide(1)"><SiteIcon name="chevron" :size="16" /></button></div></div></div></section>
        <section v-else class="news-feature empty-feature"><SiteIcon name="building" :size="48" /><h2>企业动态</h2><p>暂无已发布的图文动态</p></section>
      </template>
      <section v-if="showNews" class="news-panel surface"><div class="news-tab-header"><div class="text-tabs" role="group" aria-label="资讯分类"><button v-for="tab in newsTabs" :key="tab.key" type="button" :class="{ active: activeNews === tab.key }" :aria-pressed="activeNews === tab.key" @click="activeNews = tab.key">{{ tab.title }}</button></div><NuxtLink :to="`/${activeNews}`" class="more-link" :aria-label="`更多${newsTabs.find(t => t.key === activeNews)?.title}`"><SiteIcon name="chevron" :size="17" /></NuxtLink></div><div v-if="notices.length" class="lead-notice"><time v-if="notices[0]!.date" :datetime="notices[0]!.date"><strong>{{ notices[0]!.date.slice(8) }}</strong><span>{{ notices[0]!.date.slice(0, 7) }}</span></time><div><NuxtLink :to="`/${activeNews}/${notices[0]!.id}`">{{ notices[0]!.title || '查看详情' }}</NuxtLink><p v-if="notices[0]!.summary">{{ notices[0]!.summary }}</p></div></div><ArticleRows :items="notices.slice(1)" compact /><p v-if="!notices.length" class="empty-inline">暂无已发布资讯</p></section>
      <section v-if="showShortcuts" class="shortcut-panel surface"><SectionHeading title="快捷入口" /><div class="shortcut-grid"><NuxtLink v-for="item in shortcuts" :key="item.to" :to="item.to"><span class="shortcut-icon"><SiteIcon :name="item.icon" :size="25" /></span><strong>{{ item.title }}</strong><span>{{ item.text }}</span></NuxtLink></div></section>
    </div>
    <div v-if="showTrading || showSidebar" class="home-middle-grid" :class="{ 'has-one': !showTrading || !showSidebar }">
      <section v-if="showTrading" class="trading-panel surface"><SectionHeading title="招标信息" subtitle="公开 · 公平 · 公正" :to="tradingLink" /><div class="trading-tabs" role="group" aria-label="公告分类"><button v-for="tab in tradingTabs" :key="tab" type="button" :class="{ active: activeTrading === tab }" :aria-pressed="activeTrading === tab" @click="activeTrading = tab">{{ tab }}</button></div><div v-if="enabled('content.scope')" class="scope-filters" role="group" aria-label="项目类别"><button v-for="scope in ['全部', '工程建设', '货物采购', '服务采购']" :key="scope" type="button" :class="{ active: activeScope === scope }" :aria-pressed="activeScope === scope" @click="activeScope = scope">{{ scope }}</button></div><ArticleRows :items="tradingItems" show-type /><p v-if="!tradingItems.length" class="empty-inline">当前类别暂无公告，请切换其他项目类别。</p><NuxtLink class="list-bottom-link" :to="tradingLink">查看全部{{ activeTrading }}<SiteIcon name="arrow" :size="16" /></NuxtLink></section>
      <aside v-if="showSidebar" class="home-sidebar"><section v-if="showPolicy" class="surface policy-panel"><SectionHeading title="政策法规" to="/policies" /><ul class="policy-list"><li v-for="item in getArticles('policies').slice(0, 3)" :key="item.id"><NuxtLink :to="`/policies/${item.id}`"><SiteIcon name="book" :size="20" /><span>{{ item.title || '查看详情' }}<time v-if="item.date" :datetime="item.date">{{ item.date }}</time></span></NuxtLink></li></ul></section><section v-if="showCompany" class="company-entry"><SiteIcon name="building" :size="36" /><h2>了解我们的企业</h2><p>走进企业，了解公司概况与资质信息。</p><NuxtLink to="/about">查看公司概况<SiteIcon name="arrow" :size="16" /></NuxtLink></section></aside>
    </div>
    <section v-if="enabled('home.values') && categoryEnabled('tenders')" class="values-banner"><div><SiteIcon name="shield" :size="30" /><div><h2>让信息更透明，让合作更高效</h2><p>及时获取招标信息，便捷查阅采购结果</p></div></div><NuxtLink to="/tenders">查阅招标信息<SiteIcon name="arrow" :size="18" /></NuxtLink></section>
    <section v-if="enabled('home.showcase') && categoryEnabled('showcase')" class="showcase-section surface"><SectionHeading title="企业风采" to="/showcase" /><div class="showcase-grid"><NuxtLink v-for="item in getArticles('showcase').slice(0, 3)" :key="item.id" :to="`/showcase/${item.id}`" class="showcase-card"><div v-if="item.image" class="showcase-image"><img :src="item.image" :alt="item.title" width="420" height="230" loading="lazy"></div><h3>{{ item.title || '查看详情' }}</h3><time v-if="item.date" :datetime="item.date">{{ item.date }}</time></NuxtLink></div></section>
    <section v-if="enabled('home.contact') && categoryEnabled('contact')" class="contact-strip"><div><span class="contact-strip-icon"><SiteIcon name="phone" :size="27" /></span><div><h2>联系我们</h2><p>业务咨询、企业信息与联系地址</p></div></div><NuxtLink to="/contact">查看联系方式<SiteIcon name="arrow" :size="18" /></NuxtLink></section>
  </div>
</template>
