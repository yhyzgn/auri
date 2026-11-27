// Exact issuer aliases only; these hosts are never used as account matching rules.
const sites: [string[], string][] = [
  [['github'], 'github.com'],
  [['gitlab'], 'gitlab.com'],
  [['google', '谷歌'], 'google.com'],
  [['microsoft', '微软'], 'microsoft.com'],
  [['apple', '苹果'], 'apple.com'],
  [['amazon', '亚马逊'], 'amazon.com'],
  [['discord'], 'discord.com'],
  [['slack'], 'slack.com'],
  [['notion'], 'notion.so'],
  [['dropbox'], 'dropbox.com'],
  [['cloudflare'], 'cloudflare.com'],
  [['bitbucket'], 'bitbucket.org'],
  [['openai'], 'openai.com'],
  [['chatgpt'], 'chatgpt.com'],
  [['twitter', '推特'], 'twitter.com'],
  [['linkedin', '领英'], 'linkedin.com'],
  [['facebook'], 'facebook.com'],
  [['instagram'], 'instagram.com'],
  [['reddit'], 'reddit.com'],
  [['steam'], 'steampowered.com'],
  [['zoom'], 'zoom.us'],
  [['docker'], 'docker.com'],
  [['npm'], 'npmjs.com'],
  [['vercel'], 'vercel.com'],
  [['netlify'], 'netlify.com'],
  [['aws', 'amazon web services'], 'aws.amazon.com'],
  [['azure', 'microsoft azure'], 'azure.microsoft.com'],
  [['google cloud', 'gcp', '谷歌云'], 'cloud.google.com'],
  [['百度', 'baidu'], 'baidu.com'],
  [['腾讯', 'tencent'], 'tencent.com'],
  [['qq'], 'qq.com'],
  [['微信', 'wechat', 'weixin'], 'weixin.qq.com'],
  [['阿里巴巴', 'alibaba'], 'alibaba.com'],
  [['淘宝', 'taobao'], 'taobao.com'],
  [['天猫', 'tmall'], 'tmall.com'],
  [['支付宝', 'alipay'], 'alipay.com'],
  [['阿里云', 'aliyun', 'alibaba cloud'], 'aliyun.com'],
  [['京东', 'jd'], 'jd.com'],
  [['拼多多', 'pinduoduo'], 'pinduoduo.com'],
  [['飞书', 'feishu'], 'feishu.cn'],
  [['钉钉', 'dingtalk'], 'dingtalk.com'],
  [['企业微信', 'wecom'], 'work.weixin.qq.com'],
  [['微博', 'weibo'], 'weibo.com'],
  [['小红书', 'xiaohongshu'], 'xiaohongshu.com'],
  [['哔哩哔哩', 'bilibili'], 'bilibili.com'],
  [['抖音', 'douyin'], 'douyin.com'],
  [['快手', 'kuaishou'], 'kuaishou.com'],
  [['华为', 'huawei'], 'huawei.com'],
  [['小米', 'xiaomi'], 'mi.com'],
  [['gitcode'], 'gitcode.com'],
];

const icons = new Map<string, string>();
for (const [aliases, host] of sites) {
  for (const alias of aliases) {
    // Duplicate aliases must be resolved explicitly, never silently choose a different service.
    if (icons.has(alias)) throw new Error(`Duplicate site icon alias: ${alias}`);
    icons.set(alias, `https://${host}/favicon.ico`);
  }
}

export function issuerIcon(issuer: string): string | null {
  if (issuer.length > 200 || /[\p{C}\p{Zl}\p{Zp}]/u.test(issuer)) return null;
  const alias = issuer.trim().replace(/\p{Zs}+/gu, ' ').replace(/[A-Z]/g, letter => letter.toLowerCase());
  return icons.get(alias) ?? null;
}
