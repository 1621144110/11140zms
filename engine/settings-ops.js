  /* ---------- 设置 ---------- */
  function settings() {
    return readSettings();
  }

  /* 面板切主题时调用：记住选择，并把 token 贴到悬浮窗外壳 */
  function applyTheme(id, tokensCss, scheme) {
    const S = readSettings();
    S.theme = typeof id === 'string' ? id : '';
    S.themeCss = typeof tokensCss === 'string' ? tokensCss : '';
    S.themeScheme = (scheme === 'light' || S.theme === 'porcelain') ? 'light' : 'dark';
    writeSettings(S);
    applyShellTheme(stWin());
    return { theme: S.theme };
  }


  function setInject(on) {
    const S = readSettings();
    S.inject = !!on;
    writeSettings(S);
    return S.inject;
  }
