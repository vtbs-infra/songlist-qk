import { quotaMessage } from '#lib/server/db/quota';
import { json } from '@sveltejs/kit';
import { saveSettings } from '#lib/server/settings';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
  if (Number(request.headers.get('content-length')) > 128 * 1024)
    return json({ message: '设置或图片过大' }, { status: 413 });
  const data = await request.formData().catch(() => null);
  if (!data || typeof data.get('settings') !== 'string')
    return json({ message: '请检查设置格式' }, { status: 400 });
  try {
    return json(await saveSettings(JSON.parse(String(data.get('settings'))), data.get('avatar')));
  } catch (error) {
    const message = quotaMessage(error);
    if (message) return json({ message }, { status: 503 });
    const reason = String(error);
    if (reason.includes('site_settings.settings_version'))
      return json({ message: '设置已变更，请刷新后再保存' }, { status: 409 });
    if (reason.includes('D1_')) return json({ message: '设置未保存，请稍后重试' }, { status: 503 });
    return json(
      { message: error instanceof SyntaxError ? '设置格式错误' : (error as Error).message },
      { status: 400 }
    );
  }
};
