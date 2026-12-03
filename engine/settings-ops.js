  /* ---------- 设置 ---------- */
  function settings() {
    return readSettings();
  }

  /* 面板切主题时调用：记住选择，并把 token 贴到悬浮窗外壳 */
  function applyTheme(id, tokensCss, scheme) {
    const S = readSettings();
    S.theme = typeof id === 'string' ? id : '';
    S.themeCss = typeof tokensCss === 'string' ? tokensCss : '';
    S.themeScheme = (scheme === 'light' || S.theme === 'berrycream' || S.theme === 'minepink') ? 'light' : 'dark';
    writeSettings(S);
    applyShellTheme(stWin());
    return { theme: S.theme };
  }

  /* 面板切界面风格（材质）时调用：只记住 id 就够了。
     风格的实际 CSS 有两份——面板内部那份在 <style id="zb-style"> 里，
     外壳那份写在 FLOAT_CSS / FAB_CSS 的 [data-style="..."] 规则里，
     所以这里只需要把 id 打到外壳和悬浮球的属性上。 */
  function applyStyle(id) {
    const S = readSettings();
    S.style = (typeof id === 'string' && id && id !== 'default') ? id : 'liquid';
    writeSettings(S);
    applyShellStyle(stWin());
    return { style: S.style };
  }

  function setInject(on) {
    const S = readSettings();
    S.inject = !!on;
    writeSettings(S);
    return S.inject;
  }
