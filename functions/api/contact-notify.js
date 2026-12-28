import {
    HONEYPOT,
    str,
    parseForm,
    fromFormData,
    buildText,
    sendDingTalk
} from '../_lib/contact.js';

/**
 * Cloudflare Pages Function: POST /api/contact-notify
 *
 * 与 Netlify 版同名端点，方便调试和复用：
 *   - JSON 请求体：与 Netlify 表单通知 webhook 负载同构
 *   - application/x-www-form-urlencoded / multipart：浏览器表单直连
 *   - ?dry=1：只返回组装好的文案，不发送、不需要环境变量
 *
 * 说明：Cloudflare 上的正常联系表单走 /thanks 的 POST（functions/thanks.js），
 * 本文件主要用于与 Netlify 对齐接口、以及上线后做 dry-run 自检。
 */

const json = function (obj, status) {
    return new Response(JSON.stringify(obj), {
        status: status || 200,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'Access-Control-Allow-Origin': '*'
        }
    });
};

export function onRequestGet() {
    return json(
        { error: 'POST only', hint: '这是联系表单推送接口，请用 POST 调用；?dry=1 可只查看文案' },
        405
    );
}

export async function onRequestPost(context) {
    const { request, env } = context;
    const url = new URL(request.url);
    const ctype = (request.headers.get('content-type') || '').toLowerCase();
    let payload;

    if (ctype.indexOf('form-urlencoded') >= 0 || ctype.indexOf('multipart/form-data') >= 0) {
        let data;
        try {
            data = await parseForm(request);
        } catch (e) {
            return json({ ok: false, error: 'invalid form body' }, 400);
        }
        if (str(data[HONEYPOT]).trim() !== '') {
            console.log('[contact-notify] 蜜罐字段被填写，已丢弃该提交');
            return json({ ok: true, dropped: 'honeypot' });
        }
        payload = fromFormData(data, url.origin);
    } else {
        try {
            payload = await request.json();
        } catch (e) {
            return json({ ok: false, error: 'invalid JSON body' }, 400);
        }
    }

    const text = buildText(payload);

    if (url.searchParams.get('dry') === '1') {
        return json({ ok: true, dryRun: true, text: text });
    }

    try {
        const result = await sendDingTalk(text, env);
        console.log('[contact-notify] 已推送到钉钉群', JSON.stringify(result));
        return json({ ok: true, dingtalk: result });
    } catch (e) {
        console.error('[contact-notify] 推送失败：' + e.message);
        return json({ ok: false, error: e.message }, 500);
    }
}
