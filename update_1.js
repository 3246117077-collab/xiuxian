// ═══════════════════════════════════════
// 用户动态状态同步脚本（手动版 · 联机双人+好感度版）
// 说明：
// 1. 不再自动监听 AI 回复结束事件
// 2. 仅提供全局函数供按钮手动触发
// 3. 不会碰「用户信息」条目，只处理「用户动态状态」
// 4. 同时同步主角与联机同伴（同伴）的动态状态与人际关系好感度
// ═══════════════════════════════════════

const ENTRY_NAME = '用户动态状态';
let lastContent = '';
let isSyncing = false;

/** 解析单条关系，兼容「性别|修为|所属|关系态度|重要事件|好感度」字符串与对象格式 */
function formatRelationSummary(name, val) {
  if (val && typeof val === 'object') {
    const att = val.关系态度 || val.关系 || '未知';
    const num = Number(val.好感度);
    const fav = Number.isFinite(num) ? Math.max(-100, Math.min(100, Math.round(num))) : 0;
    return `${name}(${att}/好感${fav > 0 ? '+' + fav : fav})`;
  }
  const parts = String(val || '').split('|');
  const att = parts.length > 1 ? (parts[3] || '未知') : (parts[0] || '未知');
  const rawFav = parts[5] !== undefined ? parts[5].replace(/[^0-9+-]/g, '') : '';
  const fav = rawFav !== '' ? Math.max(-100, Math.min(100, Math.round(Number(rawFav)))) : 0;
  return `${name}(${att}/好感${fav > 0 ? '+' + fav : fav})`;
}

/** 格式化单个角色的动态状态 */
function appendCharDynamicStatus(data, lines) {
  if (data.当前境界) lines.push(`当前修为: ${data.当前境界}`);
  if (data.$修炼进度 > 0) lines.push(`修炼进度: ${data.$修炼进度}/100`);

  if (data.主修功法) {
    let gongfa = `主修功法: ${data.主修功法}`;
    if (data.功法品级) gongfa += ` (${data.功法品级})`;
    if (data.功法总层数 > 0) gongfa += ` [${data.功法已修层数}/${data.功法总层数}层]`;
    lines.push(gongfa);
  }

  if (data.习得术法) {
    const skills = data.习得术法;
    if (typeof skills === 'object' && skills !== null) {
      const skillStr = Object.entries(skills)
        .map(([name, level]) => `${name}(${level})`)
        .join('、');
      if (skillStr) lines.push(`已习术法: ${skillStr}`);
    } else if (typeof skills === 'string' && skills) {
      lines.push(`已习术法: ${skills}`);
    }
  }

  if (data.剑心境界) lines.push(`剑心境界: ${data.剑心境界}`);

  const arts = [];
  if (data.丹道境界) arts.push(`炼丹(${data.丹道境界})`);
  if (data.炼器境界) arts.push(`炼器(${data.炼器境界})`);
  if (data.阵法境界) arts.push(`阵法(${data.阵法境界})`);
  if (data.符箓境界) arts.push(`符箓(${data.符箓境界})`);
  if (data.驭兽境界) arts.push(`驭兽(${data.驭兽境界})`);
  if (data.医术境界) arts.push(`医术(${data.医术境界})`);
  if (data.傀儡术境界) arts.push(`傀儡术(${data.傀儡术境界})`);
  if (data.种植采药境界) arts.push(`种植采药(${data.种植采药境界})`);
  if (arts.length > 0) lines.push(`修真百艺: ${arts.join('、')}`);

  if (data.道途) lines.push(`当前道途: ${data.道途}`);
  if (data.所属势力) lines.push(`所属势力: ${data.所属势力}`);
  if (data.宗门地位) lines.push(`宗门地位: ${data.宗门地位}`);

  if (data._装备_武器) lines.push(`当前武器: ${data._装备_武器}`);
  if (data._装备_防具) lines.push(`当前防具: ${data._装备_防具}`);
  if (data._装备_饰品) lines.push(`当前饰品: ${data._装备_饰品}`);
  if (data.装备_灵兽) lines.push(`灵宠: ${data.装备_灵兽}`);
  if (data.异火列表) lines.push(`异火: ${data.异火列表}`);

  const locParts = [data.大区域, data.子区域, data.具体地点].filter(Boolean);
  if (locParts.length > 0) lines.push(`当前位置: ${locParts.join(' - ')}`);

  if (data.当前寿元 > 0) {
    lines.push(`寿元: 年纪${data.当前年纪}岁 寿元${data.当前寿元} 剩余${data._剩余寿元} (${data._寿元状态})`);
  }

  if (data.心魔状态 && data.心魔状态 !== '无') {
    let xinmo = `心魔状态: ${data.心魔状态}`;
    if (data.心魔名) xinmo += ` (${data.心魔名})`;
    if (data.心魔态度) xinmo += ` 态度:${data.心魔态度}`;
    lines.push(xinmo);
  }

  if (data.关系列表 && typeof data.关系列表 === 'object') {
    const rels = Object.entries(data.关系列表).map(([name, val]) => formatRelationSummary(name, val));
    if (rels.length > 0) lines.push(`人际关系: ${rels.join('、')}`);
  }
}

/** 从 stat_data 构建动态状态内容（含主角与联机同伴） */
function formatDynamicStatus(data) {
  const lines = ['<用户当前动态状态>'];
  lines.push('以下为主角与联机同伴最新的动态状态，与「用户信息」中的基础设定互补，以此处为准：');

  lines.push('【主角】');
  appendCharDynamicStatus(data, lines);

  const friend = data.同伴;
  if (friend && typeof friend === 'object' && (friend.姓名 || friend.当前境界 || friend.灵根)) {
    lines.push('');
    lines.push(`【同伴${friend.姓名 ? '·' + friend.姓名 : ''}】`);
    appendCharDynamicStatus(friend, lines);
  }

  lines.push('</用户当前动态状态>');
  return lines.join('\n');
}

/** 实际执行同步 */
async function syncDynamicStatus() {
  if (isSyncing) {
    return { ok: false, msg: '更新进行中，请稍后再试' };
  }

  isSyncing = true;

  try {
    await waitGlobalInitialized('Mvu');

    const latestId = getLastMessageId();
    if (latestId < 0) {
      return { ok: false, msg: '未找到最新消息' };
    }

    const variables = Mvu.getMvuData({ type: 'message', message_id: latestId });
    const statData = _.get(variables, 'stat_data');

    if (!statData || typeof statData !== 'object') {
      return { ok: false, msg: '未找到 stat_data' };
    }

    if (!statData.当前境界 && !statData.灵根) {
      return { ok: false, msg: '缺少关键状态数据，未执行更新' };
    }

    const content = formatDynamicStatus(statData);

    if (content === lastContent) {
      console.info('[动态状态同步] 内容无变化，跳过');
      return { ok: true, msg: '内容无变化，无需更新' };
    }

    const charWB = getCharWorldbookNames('current');
    const wbName = charWB?.primary;

    if (!wbName) {
      console.warn('[动态状态同步] 未找到主世界书');
      return { ok: false, msg: '未找到主世界书' };
    }

    await deleteWorldbookEntries(wbName, e => e.name === ENTRY_NAME);

    await createWorldbookEntries(wbName, [{
      name: ENTRY_NAME,
      enabled: true,
      strategy: {
        type: 'constant',
        keys: [],
        keys_secondary: { logic: 'and_any', keys: [] },
        scan_depth: 'same_as_global',
      },
      position: {
        type: 'before_character_definition',
        role: 'system',
        depth: 0,
        order: 2,
      },
      content,
      probability: 100,
      recursion: {
        prevent_incoming: true,
        prevent_outgoing: true,
        delay_until: null,
      },
      effect: { sticky: null, cooldown: null, delay: null },
    }]);

    lastContent = content;
    console.info('[动态状态同步] 已更新「用户动态状态」条目');

    return { ok: true, msg: '用户动态状态更新成功' };
  } catch (err) {
    console.error('[动态状态同步] 同步失败:', err);
    return { ok: false, msg: `同步失败: ${err?.message || err}` };
  } finally {
    isSyncing = false;
  }
}

async function manualSyncDynamicStatus() {
  return await syncDynamicStatus();
}

function resetDynamicStatusCache() {
  lastContent = '';
  console.info('[动态状态同步] 本地缓存已清空');
  return { ok: true, msg: '本地缓存已清空' };
}

$(() => {
  errorCatched(async () => {
    await waitGlobalInitialized('Mvu');

    globalThis.syncUserDynamicStatus = manualSyncDynamicStatus;
    globalThis.resetUserDynamicStatusCache = resetDynamicStatusCache;

    console.info('[动态状态同步] 手动模式已就绪（联机双人版）');
  })();
});