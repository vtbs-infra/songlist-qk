// Only translate known D1 quota errors. Do not expose SQL or bound values to clients.
export function quotaMessage(error: unknown) {
  for (let e = error; e instanceof Error; e = e.cause) {
    const kind = /D1.*daily row (read|write) limit/i.exec(e.message)?.[1];
    if (kind)
      return (
        'Cloudflare 账号今日的 D1 ' +
        (kind.toLowerCase() === 'write' ? '写入' : '读取') +
        '额度已用完，请在 UTC 00:00 重置后刷新重试'
      );
  }
}
