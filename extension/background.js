chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => {
  console.error('VideoMind: 无法启用点击图标打开侧边栏', error)
})
