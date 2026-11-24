/* Market data rules shared by all hosts. All bar boundaries are UTC. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Market = api;
})(globalThis, function () {
  'use strict';
  const DAY = 86400000, EPOCH = Date.UTC(2000, 0, 1);
  function positive(n) { return typeof n === 'number' && Number.isFinite(n) && n > 0; }
  function stamp(s) {
    const t = Date.parse(s);
    if (!Number.isFinite(t) || t <= EPOCH || t > Date.now() + 300000) throw Error('无效行情时间');
    return t;
  }
  function gold(raw) {
    if (raw.symbol !== 'XAU' || raw.currency !== 'USD' || !positive(raw.price)) throw Error('无效美元金价');
    return { value: raw.price, time: stamp(raw.updatedAt) };
  }
  // BOC quotes CNY per 100 USD. Select by column names, not fixed offsets.
  function fx(html) {
    const text = s => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim();
    const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m =>
      [...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => text(c[1])));
    const header = rows.find(r => r.includes('现汇买入价') && r.includes('现汇卖出价'));
    const row = header && rows.find(r => r[header.indexOf('货币名称')] === '美元');
    if (!row) throw Error('找不到美元现汇牌价');
    const buy = +row[header.indexOf('现汇买入价')], sell = +row[header.indexOf('现汇卖出价')];
    let date = row[header.indexOf('发布日期')] || '';
    if (!date.includes(':')) date += ' ' + (row[header.indexOf('发布时间')] || '');
    const m = /^(\d{4})[-/.](\d{2})[-/.](\d{2})\s+(\d{2}:\d{2}:\d{2})$/.exec(date.trim());
    if (!m || !positive(buy) || !positive(sell) || buy > sell) throw Error('无效美元现汇牌价');
    return {value: (buy + sell) / 200, time: stamp(`${m[1]}-${m[2]}-${m[3]}T${m[4]}+08:00`)};
  }
  // Sina XAU minLine_1d is one trading session, which may cross midnight.
  // Only the first row has the four-field session header; use the full Beijing
  // timestamp on every row, not the HH:mm alone or the machine's local date.
  function intraday(raw) {
    const rows = raw?.result?.data?.minLine_1d;
    if (raw?.result?.status?.code !== 0 || !Array.isArray(rows) || !rows.length || rows.length > 2000) throw Error('无效分时响应');
    const points = new Map();
    for (const [i, row] of rows.entries()) {
      const offset = i === 0 ? 4 : 0;
      if (!Array.isArray(row) || row.length !== offset+6) continue;
      const date = row[offset+5], value = Number(row[offset+1]);
      if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d \d\d:\d\d:00$/.test(date) || date.slice(11,16) !== row[offset] || !positive(value)) continue;
      const time = Date.parse(date.replace(' ', 'T')+'+08:00');
      if (time > EPOCH && time <= Date.now()+60000) points.set(time, {time, value});
    }
    const ordered = [...points.values()].sort((a,b)=>a.time-b.time);
    if (!validMinutes(ordered)) throw Error('无有效交易时段');
    return ordered;
  }
  function validMinutes(p) {
    return Array.isArray(p) && p.length > 0 && p.length <= 1441 &&
      p.every((v,i)=>v && positive(v.value) && positive(v.time) && v.time % 60000 === 0 && v.time <= Date.now()+60000 && (!i || v.time > p[i-1].time)) &&
      p[p.length-1].time - p[0].time <= DAY;
  }
  function periodKey(t, period) {
    const day = Math.floor(t / DAY) * DAY;
    if (period === 'D') return day;
    if (period === 'W') return day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
    if (period === 'M') { const d = new Date(day); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); }
    throw Error('未知周期');
  }
  function push(out, time, open, high, low, close) {
    const last = out[out.length - 1];
    if (last && last.time === time) { last.high = Math.max(last.high, high); last.low = Math.min(last.low, low); last.close = close; }
    else out.push({time, open, high, low, close});
  }
  function aggregate(days, period) {
    const out = [];
    for (const b of days) push(out, periodKey(b.time, period), b.open, b.high, b.low, b.close);
    return out;
  }
  // ForexSB's Dukascopy M30 stream: minutes since 2000, four scaled prices,
  // volume, optional spread. Check timestamps to disambiguate the two formats.
  function decodeDays(buffer, scale) {
    if (!positive(scale) || !buffer.byteLength || buffer.byteLength > 32e6) throw Error('无效历史文件');
    const v = new DataView(buffer), n = v.byteLength;
    const size = [28, 24].find(k => {
      if (n % k) return false;
      let prev = -1;
      for (let i = 0; i < n; i += k) {
        const t = v.getInt32(i, true); if (t <= prev || t < 0 || EPOCH + t * 60000 > Date.now() + 1800000) return false; prev = t;
      }
      return true;
    });
    if (!size) throw Error('不支持的历史数据格式');
    const out = [], lastTime = EPOCH + v.getInt32(n - size, true) * 60000;
    for (let i = 0; i < n; i += size) {
      const t = EPOCH + v.getInt32(i, true) * 60000;
      if (t < lastTime - 5 * 366 * DAY) continue;
      const [o,h,l,c] = [4,8,12,16].map(j => v.getInt32(i+j, true)/scale);
      if (!(l > 0 && h >= Math.max(o,c) && l <= Math.min(o,c))) throw Error('无效历史价格');
      push(out, periodKey(t, 'D'), o, h, l, c);
    }
    return {days: out, lastTime};
  }
  const GRAMS_PER_TROY_OUNCE = 31.1034768;
  // Input and cache are always USD/troy oz. Round only when formatting text.
  function convert(usd, currency, rate, unit = 'oz') {
    if (!positive(usd) || !['oz', 'g'].includes(unit)) return null;
    const multiplier = currency === 'USD' ? 1 : currency === 'CNY' ? rate : null;
    if (!positive(multiplier)) return null;
    return usd * multiplier / (unit === 'g' ? GRAMS_PER_TROY_OUNCE : 1);
  }
  return { DAY, gold, fx, intraday, validMinutes, periodKey, aggregate, decodeDays, convert, positive };
});
