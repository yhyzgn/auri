import { describe, expect, test } from 'bun:test';
import { accountIcon, countdown } from '../lib/account-presentation';

describe('remote account icons', () => {
  test('uses only a single validated exact domain and its HTTPS favicon', () => {
    expect(accountIcon({ issuer: 'Private', domains: ['github.com'] })).toBe('https://github.com/favicon.ico');
    expect(accountIcon({ issuer: 'Google', domains: ['private.test'] })).toBe('https://private.test/favicon.ico');
    expect(accountIcon({ issuer: 'Private', domains: [' Example.COM. ', 'example.com'] })).toBe('https://example.com/favicon.ico');
    expect(accountIcon({ issuer: 'Private', domains: ['BÜCHER.example'] })).toBe('https://xn--bcher-kva.example/favicon.ico');
  });

  test('uses a curated local issuer dictionary without requiring domain rules', () => {
    for (const [issuer, host] of [
      ['GitHub', 'github.com'], ['GitLab', 'gitlab.com'], ['Google', 'google.com'],
      ['Microsoft', 'microsoft.com'], ['Apple', 'apple.com'], ['Amazon', 'amazon.com'],
      ['Discord', 'discord.com'], ['Slack', 'slack.com'], ['Notion', 'notion.so'],
      ['Dropbox', 'dropbox.com'], ['Cloudflare', 'cloudflare.com'], ['Bitbucket', 'bitbucket.org'],
      ['OpenAI', 'openai.com'], ['ChatGPT', 'chatgpt.com'], ['Twitter', 'twitter.com'],
      ['LinkedIn', 'linkedin.com'], ['Facebook', 'facebook.com'], ['Instagram', 'instagram.com'],
      ['Reddit', 'reddit.com'], ['Steam', 'steampowered.com'], ['Zoom', 'zoom.us'],
      ['Docker', 'docker.com'], ['npm', 'npmjs.com'], ['Vercel', 'vercel.com'], ['Netlify', 'netlify.com'],
      ['AWS', 'aws.amazon.com'], ['Azure', 'azure.microsoft.com'], ['Google Cloud', 'cloud.google.com'],
      ['百度', 'baidu.com'], ['腾讯', 'tencent.com'], ['QQ', 'qq.com'], ['微信', 'weixin.qq.com'],
      ['阿里巴巴', 'alibaba.com'], ['淘宝', 'taobao.com'], ['天猫', 'tmall.com'], ['支付宝', 'alipay.com'],
      ['阿里云', 'aliyun.com'], ['京东', 'jd.com'], ['拼多多', 'pinduoduo.com'], ['飞书', 'feishu.cn'],
      ['钉钉', 'dingtalk.com'], ['企业微信', 'work.weixin.qq.com'], ['微博', 'weibo.com'],
      ['小红书', 'xiaohongshu.com'], ['哔哩哔哩', 'bilibili.com'], ['抖音', 'douyin.com'],
      ['快手', 'kuaishou.com'], ['华为', 'huawei.com'], ['小米', 'mi.com'], ['GitCode', 'gitcode.com'],
    ]) {
      expect(accountIcon({ issuer: issuer! })).toBe(`https://${host}/favicon.ico`);
      expect(accountIcon({ issuer: issuer!, domains: [] })).toBe(`https://${host}/favicon.ico`);
    }
  });

  test('matches whole aliases with case and spacing normalization, not punctuation or confusables', () => {
    for (const [issuer, host] of [
      ['  gItHuB\u00a0', 'github.com'], ['谷歌', 'google.com'], ['微软', 'microsoft.com'],
      ['\u3000gOoGlE\u00a0  Cloud  ', 'cloud.google.com'], ['GCP', 'cloud.google.com'],
      ['Alibaba Cloud', 'aliyun.com'], ['WeChat', 'weixin.qq.com'], ['WeCom', 'work.weixin.qq.com'],
      ['Baidu', 'baidu.com'], ['Tencent', 'tencent.com'], ['Alibaba', 'alibaba.com'], ['Taobao', 'taobao.com'],
      ['Tmall', 'tmall.com'], ['Alipay', 'alipay.com'], ['Aliyun', 'aliyun.com'], ['JD', 'jd.com'],
      ['Pinduoduo', 'pinduoduo.com'], ['Feishu', 'feishu.cn'], ['DingTalk', 'dingtalk.com'], ['Weibo', 'weibo.com'],
      ['Xiaohongshu', 'xiaohongshu.com'], ['Bilibili', 'bilibili.com'], ['Douyin', 'douyin.com'],
      ['Kuaishou', 'kuaishou.com'], ['Huawei', 'huawei.com'], ['Xiaomi', 'mi.com'],
    ]) expect(accountIcon({ issuer: issuer! })).toBe(`https://${host}/favicon.ico`);
    for (const issuer of ['Private', 'Acme 公司', 'Google Authenticator', 'Microsoft Authenticator',
      'GitHub Enterprise', 'GitHub:alice', 'Google-Cloud', 'Git.Hub', '企业 微信', 'ＧｉｔＨｕｂ',
      'GіtHub', 'SlacK', 'X', 'jd.com', 'github.com', 'https://github.com', 'user@github.com', '__proto__', 'constructor',
      'GitHub\n', 'Git\u200bHub', 'Google\u2028Cloud', '', 'x'.repeat(201)]) {
      expect(accountIcon({ issuer })).toBeNull();
    }
  });

  test('never uses the account label or secret to select or build an icon URL', () => {
    const account = { issuer: 'Private', label: 'GitHub', secret: 'Google' };
    expect(accountIcon(account)).toBeNull();
    expect(accountIcon({ ...account, issuer: 'GitHub' })).toBe('https://github.com/favicon.ico');
  });

  test('uses issuer icons for valid wildcard or multiple rules without modifying matching rules', () => {
    for (const domains of [['*.github.com'], ['github.com', '*.github.com'], ['github.com', 'google.com'], ['google.com', 'github.com']]) {
      const before = [...domains];
      expect(accountIcon({ issuer: 'Google', domains })).toBe('https://google.com/favicon.ico');
      expect(accountIcon({ issuer: 'Private', domains })).toBeNull();
      expect(domains).toEqual(before);
    }
  });

  test('rejects malformed rules instead of letting URL parsing repair them', () => {
    for (const domain of ['https://github.com', 'github.com/path', 'user@github.com', 'github.com:443', 'github.com?secret=value', 'github.com#fragment', 'github.com\\evil.test', 'github.com\n', '127.1', '']) {
      expect(accountIcon({ issuer: 'GitHub', domains: [domain] })).toBeNull();
      expect(accountIcon({ issuer: 'GitHub', domains: ['github.com', domain] })).toBeNull();
    }
  });
});

describe('countdown presentation', () => {
  test.each([1, 30, 60, 300])('uses fractional progress and proportional colors for a %is period', period => {
    const duration = period * 1000;
    expect(countdown(duration * 4, period)).toEqual({ remaining: period, offset: 0, tone: 'normal' });
    expect(countdown(duration * 4.5, period)).toEqual({ remaining: Math.ceil(period / 2), offset: 50, tone: 'normal' });
    expect(countdown(duration * 4.75, period)).toEqual({ remaining: Math.ceil(period / 4), offset: 75, tone: 'warning' });
    const ending = countdown(duration * 4.9, period);
    expect(ending.remaining).toBe(Math.ceil(period / 10));
    expect(ending.offset).toBeCloseTo(90);
    expect(ending.tone).toBe('ending');
    expect(countdown(duration * 5 - 1, period).remaining).toBe(1);
    expect(countdown(duration * 5, period)).toEqual({ remaining: period, offset: 0, tone: 'normal' });
  });

  test('changes color at one-third and one-sixth remaining without rounding seconds', () => {
    expect(countdown(19_999, 30).tone).toBe('normal');
    expect(countdown(20_000, 30).tone).toBe('warning');
    expect(countdown(24_999, 30).tone).toBe('warning');
    expect(countdown(25_000, 30).tone).toBe('ending');
    expect(countdown(29_125, 30)).toEqual({ remaining: 1, offset: 29_125 / 30_000 * 100, tone: 'ending' });
  });
});
