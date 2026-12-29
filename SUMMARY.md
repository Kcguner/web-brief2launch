# web-brief2launch — Depo Özeti

Kanonik ayrıntılar için `README.md` ve `AGENTS.md` geçerlidir; bu dosya
kısa, güncel bir giriş özetidir.

## Amaç

Bir web sitesini fikirden yayına ve bakıma götüren, taşınabilir
(harness bağımsız) bir agent skill setidir. Çalıştırılabilir bir web
uygulaması yoktur: Markdown skill dosyaları ve Node.js >= 22 ile
çalışan, bağımlılıksız yardımcı script'ler vardır. Sürüm 0.1.0,
lisans MIT.

Temel fikir: 13 aşamalı iş akışını kanıt kapılarıyla yönetmek,
mühendislik aşamalarını dış skill paketlerine devretmek ve kanıtsız
hiçbir aşamayı "tamam" saymamak. Dış paketler repoya kopyalanmaz;
pinli liste `skills/website-master/scripts/bootstrap.mjs` içindedir
ve kurulum aşama aşama, kullanıcı onayıyla yapılır.

## Yapı

```
skills/                 8 yerel skill (aşağıda)
scripts/                validate, generate-commands, shrink-images
commands/                kanonik /webmaster istemi + üretilmiş dosyalar
.github/workflows/      CI: validate.yml
docs/trigger-tests.md   manuel skill tetikleme testi
assets/                 README görselleri
package.json            node >=22, validate/check:commands/test script'leri
README.md, AGENTS.md    kurulum, yönlendirme, uyumluluk
```

## 8 yerel skill

| Skill | Rol |
|-------|-----|
| `start` | 13 aşamayı tek oturumda yürüten sürücü |
| `website-master` | Orkestratör: aşama, kapı, ilerleme; `stages.md`, `reference.md`, `ledger-rule.md`, `scripts/bootstrap.mjs` |
| `website-intake` | Soru bankası, onaylı `docs/brief.md` üretir |
| `site-audit` | Mevcut site/repo için salt-okunur, önem sıralı denetim |
| `seo` | `scripts/audit.mjs` ile teknik/on-page SEO denetimi |
| `legal-compliance` | Gizlilik, çerez, KVKK/GDPR (hukuki tavsiye değildir) |
| `monitoring-maintenance` | Analytics, hata, uptime, bakım takvimi |
| `final-quality-gate` | `scripts/gate.mjs` ile tek PASS/FAIL yayın kararı |

Her `SKILL.md` 200 satırın altındadır; uzun listeler aynı klasörde
`checklist.md` / `reference.md` olarak durur.

## 6 Node script'i

| Script | Satır | Görev |
|--------|-------|-------|
| `skills/website-master/scripts/bootstrap.mjs` | 475 | Sabit, pinli bağımlılık kurulumu (`--stage`, `--yes`, `--agent`) |
| `skills/seo/scripts/audit.mjs` | 870 | `--url` veya `--dir` ile SEO denetimi, JSON rapor |
| `skills/final-quality-gate/scripts/gate.mjs` | 424 | Proje `docs/` çıktılarından yapısal yayın kapısı |
| `scripts/validate.mjs` | 1118 | Depo öz-denetimi, 13 kontrol |
| `scripts/generate-commands.mjs` | 134 | `/webmaster` harness dosyalarını üretir (`--check`) |
| `scripts/shrink-images.mjs` | 91 | macOS `sips` ile görselleri küçültür (yalnız macOS) |

## Üretilmiş komut dosyaları ve CI

`node scripts/generate-commands.mjs --check` çıktısı
`OK 17 command files match commands/webmaster.md` olmalıdır; kanonik
girdi `commands/webmaster.md` değişince dosyalar yeniden üretilir.
CI (`.github/workflows/validate.yml`) her push/PR'da Node 22 ve 24,
Ubuntu/Windows/macOS üzerinde öz-denetimi ve komut senkron kontrolünü
çalıştırır (`permissions: contents: read`, ref başına concurrency).

## Doğrulama

```bash
node scripts/validate.mjs                     # 13/13 PASS
node scripts/generate-commands.mjs --check    # OK 17
npm run validate                              # aynı öz-denetim
npm run check:commands                        # aynı senkron kontrolü
npm test                                      # aynı öz-denetim
```

Kurulum, bağımlılık pinleri, agent uyumluluk tablosu ve aşama
kapılarının ayrıntısı için `README.md`, `AGENTS.md` ve
`skills/website-master/stages.md` okunmalıdır.
