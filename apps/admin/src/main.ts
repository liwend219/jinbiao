import { createApp } from 'vue'
import { ElAlert, ElCard, ElEmpty, ElMenu, ElMenuItem, ElSubMenu, ElTag, ElMessage, ElMessageBox } from 'element-plus'
import 'element-plus/dist/index.css'
import './styles/main.css'
import App from './App.vue'
import { router } from './router'
const app = createApp(App).use(router)
for (const component of [ElAlert, ElCard, ElEmpty, ElMenu, ElMenuItem, ElSubMenu, ElTag, ElMessage, ElMessageBox]) app.use(component)
app.mount('#app')
