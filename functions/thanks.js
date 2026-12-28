import {
    HONEYPOT,
    str,
    parseForm,
    fromFormData,
    buildText,
    sendDingTalk
} from './_lib/contact.js';

/**
 * Cloudflare Pages Function: 接住联系表单提交（位于 /thanks 路由下）
 *
 * 为什么是 /thanks：contact.html 的 <form method="POST" action="/thanks"> 在 Netlify
 * 由 Netlify Forms 在边缘接管；Cloudflare Pages 没有表单服务，所以由这个函数接管
 * POST /thanks：解析表单 → 蜜罐校验 → 推钉钉 → 303 跳回 /thanks（PRG 模式）。
 *
 * 未改 contact.html：
 *   - 表单里的 data-netlify / form-name / subject / bot-field 在 Cloudflare 侧只是普通字段或无害属性
 *   - 浏览器提交的 POST 只认 action="/thanks"，所以两边都不需要改 HTML
 *
 * 只在 Cloudflare Pages 生效；Netlify 上这个目录不参与构建。
 */

export function onRequestGet(context) {
    /* GET /thanks 交回静态资源（thanks.html） */
    return context.next();
}

export async function onRequestPost(context) {
    const { request, env } = context;
    const reqUrl = new URL(request.url);

    let data;
    try {
        data = await parseForm(request);
    } catch (e) {
        return errorPage('请求格式有误，请返回重试。', 400);
    }

    /* 蜜罐被填写 → 静默丢弃，仍跳感谢页（不给机器人任何反馈） */
    if (str(data[HONEYPOT]).trim() !== '') {
        console.log('[thanks] 蜜罐字段被填写，已丢弃该提交');
        return Response.redirect(new URL('/thanks', reqUrl).toString(), 303);
    }

    const payload = fromFormData(data, reqUrl.origin);
    const text = buildText(payload);

    try {
        const result = await sendDingTalk(text, env);
        console.log('[thanks] 新留言已推送到钉钉', JSON.stringify(result));
    } catch (e) {
        console.error('[thanks] 钉钉推送失败：' + e.message);
        return errorPage('留言发送失败：' + escapeHtml(e.message) + '<br>请稍后重试，或直接发邮件到 hzk_team@163.com。', 502);
    }

    /* 有 KV 绑定时顺手存一份留言存档（无绑定则跳过，不影响推送） */
    if (env.METRICS) {
        try {
            const key = 'contact:' + Date.now() + ':' + Math.random().toString(36).slice(2, 8);
            const record = {};
            Object.keys(data).forEach(function (k) {
                if (['form-name', 'bot-field'].indexOf(k) < 0) record[k] = data[k];
            });
            await env.METRICS.put(key, JSON.stringify({ at: new Date().toISOString(), ...record }));
        } catch (e) {
            console.warn('[thanks] 留言存档写入 KV 失败: ' + e.message);
        }
    }

    /* PRG：重定向到 GET /thanks，避免刷新重复提交 */
    return Response.redirect(new URL('/thanks', reqUrl).toString(), 303);
}

function escapeHtml(s) {
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function errorPage(message, status) {
    const html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<title>发送失败 · HZK 博客</title></head>' +
        '<body style="font-family:system-ui,sans-serif;max-width:520px;margin:15vh auto;padding:0 24px;line-height:1.7;color:#333">' +
        '<h1 style="font-size:20px">留言没有发送成功</h1>' +
        '<p>' + message + '</p>' +
        '<p><a href="/contact">← 返回联系页</a></p>' +
        '</body></html>';
    return new Response(html, {
        status: status || 500,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    });
}
