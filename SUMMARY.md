# web-brief2launch — Detaylı Depo Özeti

> Bu dosya, deponun 2026-11-11 tarihindeki hâlinin tam taramasıdır.
> Kaynak dosyalar değişirse bu özet de güncellenmelidir.
> 2026-11-16: tam denetim yapıldı ve tüm bulgular düzeltildi (§15).
> 2026-12-28: ikinci denetim; sayılar, komutlar ve script davranışları bu
> tarihteki ağaca göre güncellendi (§16).
> 2026-12-28: üçüncü denetim; kalan bulgular düzeltildi (§17).
> 2026-12-28: dördüncü tur; aşamalı bağımlılık kurulumu ve gövde sıkıştırması (§18).
> 2026-12-28: beşinci tur; yayın kapısı rapor denetimi, bootstrap çıkış kodları, Node 22+ ve üç işletim sistemli CI, aşama tablosu senkron kontrolü (§19).

## 1. Kısa özet

Bu depo, bir web sitesini **fikirden yayına ve sonrasındaki bakıma** kadar
götüren, taşınabilir (harness bağımsız) bir **agent skill seti**dir. İçinde
çalıştırılabilir bir web uygulaması yoktur; Markdown talimat dosyaları ve
isteğe bağlı Node.js (>= 18) yardımcı script'leri vardır.

- **Sürüm:** 0.1.0
- **Lisans:** MIT — Copyright (c) 2026 Kaan Can Güner
- **Boyut:** 50 dosya (`.git` hariç), 36 Markdown dosyası, 6 `.mjs` script'i
- **Kurulum kaynağı:** `web-brief2launch` (`Kcguner/web-brief2launch`)
- **Kendi doğrulaması:** `node scripts/validate.mjs` → **13/13 PASS**

Temel fikir: sekiz yerel skill ile 13 aşamalı bir iş akışı yönetmek; mühendislik
aşamalarını (planlama, UI/UX, frontend, backend, performans, güvenlik, test,
deploy) kopyalamak yerine üç dış skill paketine devretmek ve hiçbir şeyi kanıtsız
"tamam" saymamak.

---

## 2. Tasarım felsefesi

1. **Tek doğruluk kaynağı:** Dış skill paketleri repoya kopyalanmaz; ad ve repo
   ile referans verilir. Böylece bilgi çürümesi (drift) önlenir.
2. **Orkestratör iş yapmaz:** `website-master` yalnızca aşamayı belirler, doğru
   skill dosyasını açar, kapıyı (gate) kontrol eder ve ilerlemeyi kaydeder.
3. **Kanıtsız geçiş yok:** Her aşamanın ölçülebilir bir kapısı ve yazılı bir
   çıktı dosyası vardır. "Yaptım" demek yetmez; komut çıktısı, rapor veya
   kullanıcı onayı gerekir.
4. **Dürüstlük:** Terminal, tarayıcı, ağ veya deploy erişimi yoksa ajan bunu
   söylemek ve manuel adım vermek zorundadır. Sahte metrik, test sonucu veya
   hukuki onay üretilemez.
5. **Ürün bağımsızlığı:** Skill metinlerinde ürüne özel araç, komut veya
   entegrasyon adı yoktur. Tek istisna: Lighthouse performans skoru (ölçüm
   standardı olarak adı geçiyor, zorunlu ürün değil).
6. **Dil kuralı:** Skill dosyaları, kod, commit ve dosya adları İngilizce;
   kullanıcıya gösterilen rapor/brief/plan/mesaj kullanıcının dilinde.
7. **İnsan onayı yalnızca karar noktalarında:** Rutin aşamalar kapıyı geçince
   otomatik ilerler; ajan sadece gerçek kararlarda durur.

---

## 3. Mimari

```
AGENTS.md  (evrensel giriş, klon kurulumunda gelir)
README.md  (kurulum, bağımlılıklar, uyumluluk)
│
├─ skills/start/            SKILL.md    13 aşamayı tek oturumda yürüten sürücü (120 satır)
├─ skills/website-master/   ← ORKESTRATÖR (142 satır)
│   ├─ SKILL.md                    aşama seçimi, kapılar, karar noktaları
│   ├─ stages.md                   13 aşama haritası, faz eşlemesi, derinlik tablosu
│   ├─ reference.md                IA (Aşama 2) + Backend/Veri (Aşama 5) checklist'leri
│   ├─ ledger-rule.md              ortak hata/öğrenim defteri kuralları (13 aşama)
│   └─ scripts/bootstrap.mjs       bağımlılık kurucu, aşamalı (467 satır)
│
├─ skills/website-intake/   SKILL.md    soru bankası → docs/brief.md (136 satır)
├─ skills/site-audit/       SKILL.md    salt-okunur site denetimi (100 satır)
├─ skills/seo/              SKILL.md    teknik + on-page SEO (129 satır)
│   ├─ checklist.md                     genişletilmiş SEO denetimi
│   ├─ reference.md                     hazır snippet'ler
│   └─ scripts/audit.mjs                otomatik SEO denetleyici (865 satır)
├─ skills/legal-compliance/ SKILL.md    KVKK/GDPR/çerez/şartlar (102 satır)
│   └─ checklist.md                     yargı bölgesi matrisi, sayfa içerikleri
├─ skills/monitoring-maintenance/ SKILL.md  analytics/hata/uptime/bakım (96 satır)
│   └─ checklist.md                     aylık/çeyreklik/yıllık rutinler
├─ skills/final-quality-gate/ SKILL.md  tek PASS/FAIL yayın kararı (155 satır)
│   ├─ checklist.md                     10 bölümlü tam yayın kontrol listesi
│   └─ scripts/gate.mjs                 yapısal kapı kontrolü (364 satır)

scripts/validate.mjs             depo öz-denetimi (13 kontrol)
scripts/generate-commands.mjs    /webmaster komut dosyalarını üretir (127 satır)
scripts/shrink-images.mjs        görselleri küçültür (85 satır)
commands/                        kanonik /webmaster istemi + 16 üretilmiş harness dosyası
.github/workflows/validate.yml   CI: her push/PR'da Node 22 ve 24, Ubuntu/Windows/macOS
docs/trigger-tests.md            22 manuel skill tetikleme testi
```

**Toplam:** 8 yerel skill, 6 Node.js script'i,
36 Markdown dosyası. SKILL.md dosyalarının tamamı 200 satır sınırının altında
(en uzun: `final-quality-gate`, 155 satır); uzun listeler `checklist.md` /
`reference.md` dosyalarına taşınmış.

---

## 4. 13 aşamalı iş akışı

`stages.md` aşamaları, hangi skill'in çalışacağını, çıktı dosyasını ve
ölçülebilir kapıyı tanımlar:

| # | Aşama | Skill | Çıktı | Kapı |
|---|-------|-------|-------|------|
| 0 | Intake & keşif | `website-intake` + dış `brainstorming` | `docs/brief.md` | Brief kullanıcı tarafından onaylı |
| 1 | Planlama | dış `writing-plans`, `planning-and-task-breakdown` | `docs/plan.md` | Her görevin sahibi, dosyası ve doğrulanabilir kriteri var; Stage 6 SEO audit açık bir görev (komut + indekslenebilir sayfalarda sıfır hata) |
| 2 | Bilgi mimarisi | `reference.md` §IA | `docs/ia.md` | Sitemap, nav, URL şeması brief ile tutarlı |
| 3 | UI/UX tasarım | dış `frontend-ui-engineering` + opsiyonel `impeccable` | `docs/design.md` + `DESIGN.md` token'ları | Breakpoint'ler, WCAG 2.1 AA kontrast/focus, tüm ekranlar |
| 4 | Frontend geliştirme | dış `frontend-ui-engineering`, `incremental-implementation` | çalışan uygulama + `docs/frontend-report.md` | Build geçer, bileşen envanteri tasarımla uyumlu, konsol hatası yok |
| 5 | Backend & veri | dış `api-and-interface-design` + `reference.md` §Backend | `docs/data-model.md` | Şema, auth, secret, migration, yedek planı belgeli ve denenmiş |
| 6 | SEO | `seo` | `docs/seo-report.md` | Script + manuel kontroller geçer |
| 7 | Performans | dış `performance-optimization` | `docs/performance-report.md` | Mobil Lighthouse ≥ 90, LCP < 2.5 s, CLS < 0.1, INP < 200 ms |
| 8 | Güvenlik | dış `security-and-hardening` | `docs/security-report.md` | Güvenlik başlıkları var, kritik/yüksek bağımlılık bulgusu yok, secret taraması temiz |
| 9 | Hukuk & uyum | `legal-compliance` | `docs/legal-review.md` | Gizlilik/çerez/KVKK/şartlar yayında ve linkli; avukat onayı kayıtlı |
| 10 | Test & QA | dış `test-driven-development`, `browser-testing-with-devtools` | `docs/test-report.md` | Ana akışlar, 404/500, formlar, mobil viewport staging'de geçer |
| 11 | Deployment | dış `ci-cd-and-automation`, `shipping-and-launch` | `docs/deployment.md` | DNS + SSL doğrulandı, staging→prod hattı çalışıyor, rollback provalı |
| 12 | İzleme & bakım | `monitoring-maintenance` + dış `observability-and-instrumentation` | `docs/monitoring.md` | Analytics/hata/uptime canlı, takvim sahipli, test alarmı iletildi ve onaylandı, restore testi tarihli, arama özelliği doğrulandı ve başlangıç ölçümü kayıtlı |
| — | **Yayın kapısı** | `final-quality-gate` | `docs/quality-gate.md` + `.json` | **PASS + kullanıcı onayı** |

### Faz eşlemesi

| Faz | Ad | Aşamalar |
|-----|----|----------|
| 0 | Intake | 0 |
| 1 | Plan | 1 |
| 2 | Aşamalı delegasyon | 2–5 |
| 3 | Sertleştirme | 6–9 |
| 4 | Doğrulama | 10 |
| 5 | Yayın | 11 + yayın kapısı |
| 6 | Operasyon | 12 |

### Proje tipine göre derinlik

`stages.md` her aşama için beş proje tipinde derinlik tanımlar:
**portfolio/brochure, blog, corporate, SaaS, e-commerce**. Seviyeler:
`full` (aynen uygula), `standard` (opsiyoneller hariç tüm checklist),
`light` (smoke + atlananların gerekçesi), `skip` (nedeni `progress.md`'ye yaz).
Listede olmayan tipler en yakın sütuna eşlenir ve seçim gerekçesiyle kaydedilir.

---

## 5. Karar noktaları (ajanın durduğu yerler)

Rutin aşamalar kapıdan geçince **otomatik ilerler**. `website-master` yalnızca
şu durumlarda durur ve "ne yapıldı / kanıt / sırada ne var / risk" özeti sunar:

1. Eksik bağımlılık (kurulum onayı)
2. Brief ve plan (Faz 0–1)
3. Brief ile çelişen kapsam değişikliği
4. Üst üste iki kez başarısız olan kapı
5. Geri alınamaz işlem (deploy, DNS değişikliği, migration, secret rotasyonu)
6. Hukuki onay
7. Yayın

Çakışma önceliği: güvenlik/hukuk > erişilebilirlik (WCAG 2.1 AA) > onaylı brief
> ölçülmüş kanıt > `final-quality-gate` (her aşamanın öz değerlendirmesini ezer).

---

## 6. Belge akışı

Tüm çıktılar kullanıcının projesindeki `docs/` klasörüne yazılır:

```
docs/brief.md ──► docs/plan.md ──► docs/ia.md ──► docs/design.md
      │                                   │
      ├──► docs/data-model.md             ├──► docs/frontend-report.md
      ├──► docs/seo-report.md + seo-audit.json
      ├──► docs/performance-report.md
      ├──► docs/security-report.md
      ├──► docs/legal-review.md
      ├──► docs/test-report.md
      ├──► docs/deployment.md
      ├──► docs/monitoring.md
      └──► docs/quality-gate.md + quality-gate.json  (PASS/FAIL)
```

Ek olarak delegasyon fazlarında `docs/handoffs/<phase>-task.md` ve
`<phase>-result.md` yazılır. Geçerli faz adları:
`intake, plan, delegation, hardening, verification, release, operate`.

Mekanik aşama raporları (4, 7, 8, 10, 12) üç başlık kullanır:
`## What ran`, `## Results`, `## Evidence`.

`docs/progress.md` formatı `gate.mjs` tarafından **birebir** ayrıştırılır:

- `Project type: <type>` satırı (düz veya `- **Project type:** static` gibi
  Markdown süslü); kanonik tipler: `static`, `portfolio`, `brochure`, `blog`,
  `corporate`, `e-commerce`, `saas`, `documentation`, `community`, `web app`,
  `other`. `Next.js static export` gibi bileşik ifade `static` sayılmaz. Gate
  token'ları doğrulamaz; yalnızca `static`, `portfolio`, `brochure`, `blog`
  için `data-model.md` muafiyeti uygular.
- Her aşama için yalnızca `status: done` ve gerekçesi kaydedilmiş
  `status: skip` yapıyı geçirir. `pending`, `in progress`, `todo`,
  `not started`, `wip`, `complete`, `skipped`, `blocked`, `blocked-manual`,
  `fail`, `failed` ve gerekçesiz `skip` (yalnızca `evidence:` alanı taşıyan
  dahil) kapıyı düşürür. Statü satır başında veya liste öğesi içinde olabilir
  (stages.md örneği gibi); tablo satırları ve kod blokları yok sayılır.
- Kod blokları dışında işaretlenmemiş her checkbox (`- [ ]` vb.) kapıyı düşürür.
- `docs/` altındaki tüm Markdown dosyalarında (`handoffs/`, `runbooks/`,
  `site-audit.md` dahil; `quality-gate.md` ve `ledger.md` hariç) `TBD` ve
  `lorem ipsum` (her harf durumunda) ile büyük harfli şablon belirteçleri
  `TODO:`, `PLACEHOLDER`, `FIXME`, `XXX:` kalmamalı (kod blokları hariç).
  Küçük harfli "placeholder" ve "todo:" tasarım/metin sözcüğü sayılır ve
  geçer.
- Gate ayrıca `docs/seo-audit.json` (parse edilebilir, `pages` dizisi) ve boş
  olmayan `docs/ledger.md` ister; eksikliği yapısal FAIL'dir. Toplam zorunlu
  girdi: 14 Markdown çıktısı + `seo-audit.json` + `ledger.md`.
- `docs/progress.md` dışında delegasyon `docs/handoffs/*.md` ve olay
  prosedürleri `docs/runbooks/*.md` de aynı işaret taramasına girer.

`.gitignore`, üretilen `docs/` çıktılarını (brief, progress, ia, design,
data-model, deployment, handoffs, json raporlar) takip dışında bırakır; girdiler
takip edilir.

---

## 7. Skill bazlı detaylar

### 7.1 `website-master` (orkestratör)

- 13 aşamayı, 7 fazı, kapıları ve ilerleme dosyasını yönetir.
- **First run (aşamalı):** her aşama başında `bootstrap.mjs --stage <id>` çalıştırılır (önce rapor, onay sonrası `--yes`);
  eksik/opsiyonel paketler kaydedilir. Proje başına bir kez şu satırın agent
  talimat dosyasına eklenmesi önerilir (onaysız asla düzenlenmez):
  `For website or web app requests, use the website-master skill first.`
- Proje tipini sınıflandırır ve her aşamanın derinliğini `progress.md`'ye yazar.
- Aynı anda yalnızca tek aşama skill'i yükler (onaylı paralel fazlar hariç).
- **On failure:** brief yoksa intake'e döner; bağımlılık yoksa aşamayı durdurur;
  kapı iki kez düşerse kullanıcıya kapsam düzeltme / istisna / plan değişikliği
  seçeneklerini sunar; terminal/tarayıcı/ağ yoksa `blocked-manual` işaretler.
- Tamamlanma: 13 aşama kayıtlı, `quality-gate.md` PASS, site canlı (veya kabul
  edilmiş erteleme), bakım sahibi ve takvim kayıtlı, açık blocker yok.

### 7.2 `website-intake`

- Amaç: kullanıcıyı sorguya boğmadan planlamaya yetecek minimum bilgiyi toplayıp
  onaylı `docs/brief.md` üretmek.
- **24 soruluk banka, 7 grupta** (A hedef/kitle, B tip/kapsam, C stack/hosting,
  D tasarım/marka, E SEO, F veri/ödeme/hukuk, G operasyon). Sorular 5–7'lik
  gruplar hâlinde sorulur; her soruda önerilen varsayılan + tek satır gerekçe +
  "sen karar ver" seçeneği vardır. "Sen karar ver" cevabı
  `decided-by-agent: true` olarak işaretlenir.
- Çıktı şablonu: Snapshot, Audience and content, Scope, Stack/hosting/access,
  Design/accessibility, SEO/languages, Data/payments/legal, Operations,
  Open questions, Decisions delegated.
- Onay olmadan planlama başlamaz. Çelişen cevaplar sessizce çözülmez; tek bir
  netleştirme sorusu sorulur.
- Kullanıcı çoğu soruyu yanıtlamazsa beş bloklayıcı gerçek (hedef, kitle,
  kapsam, stack, yargı bölgesi) ile `provisional: true` brief üretilir.

### 7.3 `seo`

- 14 adımlı süreç: otomatik audit → JSON bulguları + JavaScript-off kontrolü →
  anahtar kelime verisi veya `assumption — not verified with data` etiketi →
  başlık hiyerarşisi → `robots.txt` (Googlebot + AI bot politikası) →
  `sitemap.xml` → canonical → Schema.org JSON-LD (Organization, WebSite,
  Article, Product+Offer, BreadcrumbList) → OG/Twitter Card (≥ 1200×630) →
  indekslenebilirlik → iç linkleme/`site.linkGraph` → dil/hreflang →
  redirect'ler → `docs/seo-report.md`.
- `reference.md`: kopyala-yapıştır `<head>` şablonu, robots.txt, sitemap.xml,
  dört JSON-LD örneği, hreflang seti, redirect kuralları, başlık/açıklama
  uzunlukları. Üçüncü taraf SEO eklentisi kullanıcı onayı olmadan eklenmez.
- Tamamlanma: raporda önem dereceli bulgular + kanıt; indekslenebilir sayfalarda
  sıfır hata; sitemap/robots HTTP 200 ve tutarlı; JSON-LD sıfır hata; kritik
  bulgular düzeltilmiş veya yazılı kabul edilmiş.
- Ağ yoksa `--dir` ile yerel build denetlenir; o da yoksa `blocked-manual`.

### 7.4 `legal-compliance`

- **Hukuki tavsiye değildir**; yayın öncesi avukat onayı şarttır. Bu uyarı hem
  skill'de hem README'de hem checklist'te tekrarlanır.
- Veri akışı envanteri (form, analytics, çerez, embed, auth, ödeme, log) →
  yargı bölgesi tespiti (KVKK, GDPR, UK GDPR, CCPA/CPRA, LGPD, PIPEDA) → çerez
  onayı gereksinimi → politika sayfaları (gizlilik, çerez, KVKK aydınlatma,
  kullanım şartları, impressum, iade/kargo, erişilebilirlik) → onay UI'ı
  (kabul/reddet eşit görünürlük, ön işaretli kutu yok, geri çekme kolay) →
  veri sahibi hakları → form/embed/saklama kontrolleri → DPA, ihlal bildirimi,
  işleme kaydı → `docs/legal-review.md` → avukat incelemesi kaydı.
- Checklist: 6 rejim tetikleyicisi, veri akışı alanları, gizlilik/çerez/KVKK/
  şartlar/e-ticaret içerik listeleri, 6 adımlı çerez onay testi, kayıt tutma.
- Avukat incelemesi yoksa risk açık dille yazılır, yazılı kabul istenir ve son
  kapıda işaretlenir. Kullanıcı hukuki görüş isterse ajan görüş vermez.

### 7.5 `monitoring-maintenance`

- Tek analytics aracı + birincil dönüşüm olayları; istemci/sunucu hata takibi
  (release etiketli, yeni hata tipi ve hata oranı alarmı); iki bölgeden 1–5
  dakikalık uptime; gerçek kullanıcı veya haftalık sentetik CWV; SEO, güvenlik
  ve yedek izleme; aylık bakım takvimi; 5 olay için runbook; her alarmın sahibi.
- Checklist üç rutin seviyesi tanımlar: **aylık** (bağımlılık, hata, uptime,
  kırık link, sertifika/domain, analytics, SEO, restore, maliyet, çerez),
  **çeyreklik** (performans, erişilebilirlik, güvenlik, geri bildirim, içerik,
  kimlik rotasyonu, runbook), **yıllık** (domain/sertifika, hukuk, marka,
  sözleşme, felaket kurtarma provası).
- Alarm tasarım kuralları: kullanıcının hissettiği semptomlara alarm kur, her
  alarmın sahibi/kanalı/ilk eylemi olsun, kurulum ve yönlendirme değişikliğinde
  test et, önem ölçeği kullan, alarm yorgunluğundan kaçın.
- Tamamlanma: `monitoring.md` araç/sahip/kanalı adlandırır; test alarmı insana
  ulaşıp onaylanmıştır; restore testi tarihlidir; 3 aylık takvim sahiplidir.

### 7.6 `final-quality-gate`

- Tek yayın kararı: her aşama çıktısını okur, **aşamanın öz değerlendirmesine
  güvenmez**, kanıtı yeniden kontrol eder ve `PASS` / `FAIL` üretir.
- Girdiler: `brief`, `plan`, `progress`, `ia`, `design`, `frontend-report`,
  `data-model`, `seo-report`, `seo-audit.json`, `performance-report`,
  `security-report`, `legal-review`, `test-report`, `deployment`, `monitoring`,
  boş olmayan `ledger.md` + staging/prod URL, deploy erişimi, terminal. Eksik
  yetenek tek başına FAIL değil; satır `manual-required` olur. Taze yayın
  adayı SEO denetimi `docs/seo-audit-release.json` dosyasına yazılır.
- Her satır `pass`, `fail`, `manual-required`, `accepted-risk` olarak işaretlenir.
  Kanıtsız iddia = `fail`. Çapraz çelişkiler (SEO HTTPS diyor, güvenlik mixed
  content diyor vb.) FAIL'dir.
- PASS: sıfır `fail`, tüm `manual-required` kullanıcı kanıtıyla tamamlanmış, her
  `accepted-risk` yazılı kabul edilmiş. FAIL: bir `fail` veya onaysız
  `manual-required`.
- PASS **uygunluk** demektir; yayın için ayrıca kullanıcının açık onayı gerekir.
- Checklist 10 bölüm: yapı/süreç, SEO, performans, güvenlik, hukuk, test,
  erişilebilirlik (WCAG 2.1 AA), deployment, izleme, içerik.
- Rapor yapısı: verdict satırı → Blockers → Stage results tablosu → Accepted
  risks → açık manuel adımlar → Release approval.

---

## 8. Script'ler

Hepsi bağımlılıksız, Node.js >= 22, `--help` çıktısı `Usage:` satırı içerir.
Daha eski Node sürümünde her script `2` ile çıkar ve istenen sürümü yazar.

### 8.1 `skills/website-master/scripts/bootstrap.mjs`

Dış bağımlılıkları aşama aşama kuran sabit listeli yükleyici. `--stage <id>`
yalnızca o aşamanın dış skill'lerini raporlar/kurar (`core` = aşama 0-1 seti,
`delegation` = Faz 2 yardımcıları; `2`/`6`/`9` dış skill gerektirmez). `--stage`
seçimi `STAGES` sabit listesinden yapılır; listede olmayan skill eklenemez.
Bilinmeyen aşama `64` ile çıkar. `--stage` verilmezse tüm zorunlu skill'ler.

- **Sabit liste (`PACKAGES`):** hiçbir argüman, env değişkeni veya dosya paket
  kaynağını değiştiremez. `--source`, `--url`, `--repo`, `--from` yoktur.
- Paketler tam 40 karakterlik commit SHA'sına pinlidir; kurulum kaynağı tek
  yerde `repo@pin` olarak türetilir.
- **`--yes` olmadan kurulum yok**; varsayılan mod yalnızca raporlar ve eksik
  zorunlu paket varsa `1` ile çıkar.
- **Varsayılan kapsam proje** (`cwd`); global kurulum yalnızca `--global` ile.
  Proje kapsamı için `cwd`'de `.git` veya `package.json` aranır.
- **Agent tahmin edilmez:** 17 agent'ın config işaretçisi taranır (claude-code,
  opencode, codex, cursor, github-copilot, windsurf, gemini-cli, universal,
  qwen-code, kimi-code-cli, minimax-code, grok, kiro-cli, cline, roo, continue,
  openhands). Tek agent otomatik seçilir; sıfır/çoklu agent `--agent <id>`
  ister. Paylaşılan `.agents/skills` klasörü yerine agent config dizinleri
  kullanılır.
- Skills CLI sürümü de pinlidir: `skills@1.12.2`, `npx -y` ile. Kurulum zaman
  aşımı 300 s; zaman aşımında süreç grubu öldürülür (SIGTERM, 5 s sonra
  SIGKILL yedeği), böylece npx'in torun süreci yetim kalmaz.
- Güncel CLI dizinleri: claude-code `.claude/skills`; continue
  `.continue/skills`; diğer tüm ajanlar (universal dahil) proje `.agents/skills`,
  global `~/.agents/skills`. Universal global kurulumu 2026-12-28'de pinli CLI
  ile gerçek kurulumda doğrulandı.
- Her paket için tek `npx skills@1.12.2 add repo@pin -a <agent> -y --skill <ad> ...`
  komutu çalıştırılır; skill adları tek tek verilir, wildcard yok. Komut
  çalıştırılmadan önce yazdırılır.
- Agent config'i düzenlemez, hook kurmaz, opsiyonel paketi kurmaz.
- Kurulum sonrası doğrulama: eksik kalan varsa uyarı verir (CLI farklı klasör
  adı kullanmış olabilir), hata saymaz.
- `--json` ile `--yes` birlikte kullanılamaz.
- **Çıkış kodları:** `0` kapsamdaki tüm zorunlu paketler var; `1` eksik paket raporlandı
  veya kurulum başarısız; `2` kurulum istendi ama agent belirsiz; `64` kullanım
  hatası. Rapor modunda belirsiz agent `0` döner (liste basılır).

### 8.2 `skills/seo/scripts/audit.mjs`

- Modlar: `--url https://...` (canlı crawl) veya `--dir ./dist` (yerel HTML).
  İkisi birlikte kullanılamaz. `--out`, `--max` (varsayılan 30),
  `--allow-private` desteklenir.
- **SSRF koruması:** varsayılan olarak localhost, loopback, link-local, private,
  documentation ve multicast IPv4/IPv6 hedefleri reddedilir; IPv4-mapped IPv6
  ve oktallı/hex IPv4 formları dahil kontrol edilir. Redirect'ler manuel takip
  edilir ve her hop'ta şema + özel-host kontrolü yeniden yapılır; ayrıca
  best-effort DNS ön kontrolü özel adrese çözümlenen adları reddeder
  (resolve-then-fetch yarışı tümüyle kapatılamaz). `--allow-private` ile
  geçersiz kılınır.
- Sayfa başına: title varlık/uzunluk/tekillik, meta description, canonical
  (sayı + mutlaklık), H1 sayısı, başlık atlamaları, `lang`, OG (5 alan + görsel
  boyutu), Twitter Card (4 alan), JSON-LD parse, noindex, img alt, ince içerik.
- Site düzeyinde (`--url`): `robots.txt` parse + `Disallow` kurallarına uyarak
  crawl, `sitemap.xml` kontrolü ve sitemap URL'leriyle keşif tohumlama (sitemap
  index bir seviye açılır), ana sayfa linklerinden başlayan genişlik öncelikli
  (BFS) crawl, aynı origin keşfi, eşzamanlılık 4, yanıt boyutu 2 MB ile sınırlı,
  içerik tipi HTML olmayan sayfalar atlanır. Tırnaksız `href` değerleri de okunur.
- `--dir` modunda `robots.txt` ve `sitemap.xml` build kökünden dosya olarak
  ayrıştırılır (`sitemap-url-not-found`); HTTP durum kodu ve redirect kontrolleri
  yalnızca `--url` modunda canlı yapılır.
- Redirect'ler son URL'ye katlanır: aynı son sayfaya giden ikinci bir kayıt
  (ör. kök `/` → `/en/` yönlendirmesi ve sayfadaki `/` linki) yeniden denetlenmez,
  yalnızca redirect bulguları mevcut sayfaya eklenir. Böylece yönlendirilen bir
  sitede sahte `title-duplicate` hatası oluşmaz.
- Bağlantı grafiği redirect takma adlarını son sayfaya katlar: başka bir sayfa
  eski bir adrese (ör. `/old` → 301 `/new`) bağlantı veriyorsa kenar `/new`
  sayfasına yazılır. `/new` sahte `orphan-page` almaz; grafikte `/old` gibi
  denetlenmemiş hayalet düğüm kalmaz ve derinlik doğru hesaplanır.
- Rapor atomik yazılır (tmp + rename). Hata varsa `1`, kullanım hatasında `2`.
- Not: script'te tek ağ erişimi (`fetch`) ve iki dosya silme (`unlink`, geçici
  dosya temizliği) var; `validate.mjs` bunları bilgi amaçlı raporlar.

### 8.3 `skills/final-quality-gate/scripts/gate.mjs`

- `--docs <proje>/docs [--out ...]`. 14 zorunlu Markdown çıktısını arar:
  `brief, plan, progress, ia, design, frontend-report, data-model, seo-report,
  performance-report, security-report, legal-review, test-report, deployment,
  monitoring`; ayrıca `docs/seo-audit.json` (parse edilebilir, `pages` dizisi)
  ve boş olmayan `docs/ledger.md` zorunludur.
- `data-model.md`, `progress.md`'de proje tipi `static|portfolio|blog|brochure`
  ise opsiyoneldir (tam token eşleşmesi; `weblog` ≠ `blog`). `Project type:`
  satırı düz veya `- **Project type:** static` gibi süslü olabilir.
- Dosya var ama başlıklar dışında < 40 karakter içerik varsa "stub" bulgusu.
- Kod blokları hariç `TBD` ve `lorem ipsum` her harf durumunda, şablon
  belirteçleri ise yalnızca büyük harfle aranır: `TODO:`, `PLACEHOLDER`,
  `FIXME`, `XXX:`. Küçük harfli "placeholder" veya "todo:" düz metin sayılır
  ve geçer. Tarama `docs/` altındaki diğer `.md` dosyalarını da kapsar
  (`handoffs/`, `runbooks/`, `site-audit.md`); `quality-gate.md` ve `ledger.md`
  hariçtir.
- `progress.md`'de yalnızca `done` ve gerekçesi kaydedilmiş `skip` geçer;
  diğer her değer (liste öğesi içi dahil, tablo satırları ve kod blokları
  hariç) ve işaretsiz checkbox'lar bulgu sayılır. `skip` için `evidence:`
  alanı tek başına gerekçe yerine geçmez.
- Yayın kararını `docs/quality-gate.md` içindeki `Verdict:` satırından okur ve
  `releaseVerdict` alanına yazar. Düz ve Markdown süslü biçimler (`**Verdict:**
  PASS`, `- **Verdict:** PASS`, `Verdict: **PASS**`, `| Verdict | PASS |`)
  okunur; iki seçeneği birlikte taşıyan doldurulmamış `**Verdict: PASS | FAIL**`
  şablonu karar sayılmaz. Rapor atomik yazılır (tmp + rename).
- **Çıkış kodları:** `0` yapı geçti ve kayıtlı yayın PASS'ı var, `1` yapısal
  FAIL veya kayıtlı yayın FAIL'ı, `2` argüman/rapor yazma hatası, `3` yapısal
  PASS ama yayın kararı henüz kaydedilmemiş. `3` bilinçli: yapısal PASS yayın
  PASS'ı değildir, CI yanlış okumasın.

### 8.4 `scripts/validate.mjs`

Depo öz-denetimi; 13 kontrol çalıştırır (12. `skills/` klasörü, 13. aşama
tabloları `STAGES` ile uyumlu):

1. Her `SKILL.md` ≤ 200 satır
2. Frontmatter geçerli, `name` = klasör, `description` "Use when" ile başlar
3. Zorunlu başlıklar: Purpose, Inputs, Steps, Checklist, Completion criteria,
   Output, On failure
4. Göreli linkler gerçek dosyalara çözülür (üretilen `docs/` çıktıları hariç)
5. `skills/` altında ürün/agent adı sızıntısı yok (README/AGENTS uyumluluk
   tablosu ayrı raporlanır)
6. Dış skill adları doğrulanmış upstream listeleriyle eşleşir
7. Her script `--check`, `--help` ve üretilen mini site fixture'ında çalışır;
   `--json` sunan script'lerin çıktısı parse edilebilir JSON olmalı. Fixture
   ayrıca gate regresyonları (`blocked`, `pending`, `in progress`, `todo`,
   `not started`, `wip`, `complete`, `skipped` ve gerekçesiz `skip` → exit 1;
   `done` ve gerekçeli `skip` → exit 3; küçük harfli "placeholder" ve "todo:" →
   exit 3; büyük harf `PLACEHOLDER`, `TODO:`, `handoffs/` içi `TBD` → exit 1;
   `**Project type:** static` muafiyeti → exit 3; `Verdict: PASS` ile süslü
   biçimleri ve tablo satırı → exit 0; doldurulmamış `PASS | FAIL` şablonu →
   exit 3 ve `releaseVerdict: null`) ve geçici bir yerel HTTP sunucusuyla
   URL-modu audit regresyonları çalıştırır: loopback ve oktallı IP reddi,
   sitemap tohumlu BFS crawl, robots skip, manuel redirect takibi, kök URL
   redirect'inde kopya sayfa üretmeme, redirect kaynaklı iç bağlantının son
   sayfaya katlanması (`/old` → 301 `/new`: sahte orphan yok, derinlik 1, `/old`
   hayalet düğümü yok)
8. Script'lerin ağ/dosya silme/env/secret erişim yüzeyi listelenir (`node:dns`
   dahil)
9. `LICENSE` mevcut
10. `website-master` bir "First run" bölümü içerir
11. Bootstrap yalnızca sabit, pinli, onaylı liste kurar (argümanla kaynak
    değiştirilemez, `--yes` kapısı var, kapsam varsayılanı proje, agent tahmin
    edilmez, wildcard yok)
12. `skills/` klasörü mevcut

Fixture, `mkdtemp` ile oluşturulan benzersiz geçici klasörde çalışır ve yalnızca
beklenen prefix altındaysa silinir. Çıkış: `0` tümü geçti, `1` en az bir hata,
`2` bilinmeyen flag.

---

## 9. Bağımlılık paketleri

| Paket | Tür | Tag | Pin (commit) | Kurulan skill'ler |
|-------|-----|-----|--------------|-------------------|
| `obra/superpowers` | zorunlu | v7.0.2 | `22f0b463e7a5e579904dd6211a520321035526f7` | brainstorming, writing-plans, subagent-driven-development, dispatching-parallel-agents, test-driven-development, requesting-code-review |
| `addyosmani/agent-skills` | zorunlu | 0.6.15 | `8bfcc1f9916f2eea55494d8c1fa7f4bde867dd9e` | frontend-ui-engineering, incremental-implementation, api-and-interface-design, performance-optimization, security-and-hardening, browser-testing-with-devtools, ci-cd-and-automation, shipping-and-launch, observability-and-instrumentation, planning-and-task-breakdown |
| `pbakaus/impeccable` | opsiyonel | skill-v4.8.0 | `414603bf14c7a344edb466bb1f85690c77ce8b7d` | impeccable |

- Opsiyonel `impeccable` yalnızca kendi interaktif kurucusuyla kurulur
  (`npx impeccable install`); bootstrap onu asla çalıştırmaz. Yokluğunda Aşama 3
  manuel WCAG/design checklist kanıtıyla geçer ve fallback kaydedilir.
- Kurulum yoksa veya ağ yoksa iş akışı sınırlı modda devam eder; hangi
  aşamaların eksik olduğu `docs/progress.md`'ye yazılır. Eksik skill taklit
  edilmez.
- Uyumluluk tablosu 17 agent + generic giriş içerir; OpenCode proje kapsamı
  2026-12-28'de pinli CLI (1.12.2) ile gerçek kurulumda denendi, diğer satırlar
  "not tested" olarak kalır. Yollar pinli CLI tablosundan alınmıştır; güncel CLI
  sürümlerinde değişebilir.

---

## 10. Depo doğrulama durumu

`node scripts/validate.mjs` çıktısı (2026-12-28, ikinci denetim düzeltmeleri sonrası):

```
RESULT: PASS — 13/13 checks passed, 0 failed.
  1. 8 files checked
  2. 8 files checked
  3. 7 sections x 8 files
  4. 18 files, 0 docs/ outputs skipped
  5. clean; 7 agent-directory mention(s) in skill scripts, expected
  6. 14 referenced, 17 table rows
  7. 6 scripts; audit: Pages: 2 | errors: 0 | warnings: 4 |
     gate: Required: 14 | missing: 0 | skipped: 0 | findings: 0 |
     regressions: blocked=ok, verdict=ok, dir-files=ok, url-mode=ok
  8. network 2, delete 4, env 0, secret-path 0
  9. LICENSE found
 10-12. PASS
```

Yani depo kendi kurallarına göre tutarlı: frontmatter, satır limitleri, linkler,
bağımlılık adları, script sağlığı ve bootstrap güvenlik kuralları doğrulanmış
durumda.

---

## 11. Güçlü yönler

- **Kanıt zorunluluğu** her katmanda: aşama kapıları, `progress.md` ayrıştırma,
  `quality-gate` yeniden doğrulama ve validate fixture'ı.
- **Güvenlik bilinci:** bootstrap sabit pinli liste + `--yes` kapısı + agent
  tahmin etmeme; SEO audit'te SSRF engeli; gate'te yapısal PASS'ın yayın PASS'ı
  sayılmaması.
- **Drift önleme:** dış skill'ler kopyalanmaz; adlar doğrulanmış upstream
  listelerine karşı kontrol edilir; pin güncelleme prosedürü README'de tanımlı.
- **Gerçekçi kapsam yönetimi:** proje tipine göre derinlik, `skip` gerekçesi,
  sınırlı mod kaydı, iki kez düşen kapıda durma.
- **Hukuk sınırı net:** "legal advice değildir" uyarısı tutarlı; avukat onayı
  yoksa risk kaydı ve kapı davranışı tanımlı.
- **Küçük ve taşınabilir:** 8 skill, bağımlılıksız script'ler, ürün bağımsız
  metin; herhangi bir agent'ta `SKILL.md`, agent skill okumuyorsa `AGENTS.md`
  üzerinden çalışır.

## 12. Dikkat edilmesi gerekenler / riskler

1. **İsim tutarsızlığı (çözüldü, 2026-11-16):** Yerel klasör `webmaster-skill`,
   remote ve README `Kcguner/web-brief2launch`. `git ls-remote` ile deponun bu
   adla yayında olduğu ve `main`'in yerel HEAD ile aynı olduğu doğrulandı;
   kurulum komutu geçerli. Klonlanan klasör adı yine farklı olur.
2. **Kurulum kısmen test edilmiş:** OpenCode proje kapsamı 2026-12-28'de pinli
   `skills@1.12.2` ile denendi; diğer 16 agent için README "not tested" yazar.
   Agent yolları ve `--agent` id'leri pinli CLI tablosundan alınmıştır; CLI
   sürümü değişince yollar değişebilir.
3. **Erken sürüm (0.1.0):** Akış ve dosya formatları değişebilir; özellikle
   `progress.md` formatı `gate.mjs` tarafından sıkı ayrıştırıldığı için format
   değişikliği geriye dönük kırıcı olur.
4. **`gate.mjs` çıkış kodu 3:** Yayın kararı kaydedilmemiş yapısal PASS'ta `3`
   döner; kayıtlı `Verdict: PASS` artık `0` döner. CI hattı yalnızca `0`'ı
   başarı sayacak şekilde yazılırsa, karar öncesi aşamada yanlış negatif üretir.
5. **Proje tipi token hassasiyeti:** `Project type:` satırı (düz veya
   `- **Project type:** static` biçimi) kanonik tipler dışındaki ifadeleri (ör.
   `Next.js static export`) `data-model.md` muafiyeti tetiklemez; muafiyet
   yalnızca `static`, `portfolio`, `brochure`, `blog` token'ları için geçerlidir.
6. **İçerik doğruluğu:** `quality-gate` bir süreç kapısıdır; hukuki uygunluk,
   güvenlik veya performansı kendi başına garanti etmez. Kanıt dosyalarının
   gerçekten ölçüm içermesi gerekir.
7. **Ağ/servis bağımlılığı:** SEO audit ve bootstrap sırasıyla hedef siteye ve
   `npx`/npm registry'ye erişim ister; kapalı ortamda manuel moda düşer.
8. **Bakım yükü:** Dış skill paketleri güncellendikçe pinler, README tablosu ve
   `validate.mjs` içindeki doğrulanmış isim listeleri birlikte güncellenmelidir;
   aksi halde validate 6. kontrolü düşer.

---

## 13. Hızlı kullanım

```bash
# 1) Kurulum (skills CLI; tüm sekiz skill)
npx skills add Kcguner/web-brief2launch --skill '*'

# veya klonla (AGENTS.md de gelir)
git clone https://github.com/Kcguner/web-brief2launch.git

# 2) İlk istekte bağımlılık kontrolü (hedef proje kökünde)
node <skill-folder>/scripts/bootstrap.mjs
node <skill-folder>/scripts/bootstrap.mjs --yes
node <skill-folder>/scripts/bootstrap.mjs --yes --agent opencode

# 3) Depoyu doğrula
node scripts/validate.mjs

# 4) Yayın öncesi yapısal kapı
node <skill-folder>/scripts/gate.mjs --docs ./docs --out docs/quality-gate.json

# 5) SEO denetimi
node <skill-folder>/scripts/audit.mjs --url https://example.com --out docs/seo-audit.json
node <skill-folder>/scripts/audit.mjs --dir ./dist --out docs/seo-audit.json
```

Agent akışı: istek → `website-master` → intake → onaylı `brief.md` → onaylı
`plan.md` → 13 aşama (rutin olanlar otomatik, kararlarda durur) →
`final-quality-gate` PASS + kullanıcı onayı → yayın → `monitoring-maintenance`.

---

## 14. Commit geçmişi (özet)

| Commit | Mesaj |
|--------|-------|
| `c67f8f9` | fix: harden helper scripts and align skill docs after full audit |
| `9ba86a3` | fix: align bootstrap agent paths with the skills CLI |
| `6f36933` | fix: keep website-master SKILL.md within the 200-line rule |
| `ddecbaf` | fix: auto-advance routine stages; ask only at decision points |
| `fe5a475` | feat: one-command setup with pinned dependency bootstrap |
| `46b36bc` | fix: safe temp cleanup, reject non-http(s) URLs, content-based release stub check |
| `74eee78` | feat: portable brief-to-launch website skill set v0.1.0 |

Geçmiş, olgunlaşma yönünü gösteriyor: önce iskelet (13 aşama + 6 skill), sonra
tek komutla kurulum ve pinleme, ardından karar noktalarının azaltılması, satır
limiti ve script sertleştirmeleri.

---

## 15. 2026-11-16 denetim düzeltmeleri

Tam denetimde bulunan ve düzeltilen sorunlar (öncelik sırasıyla):

1. **gate.mjs statü parse'u (kritik):** stages.md örnek formatındaki liste içi
   `status: blocked/failed` ve numaralı liste statüleri artık yakalanıyor;
   tablo satırları ve kod blokları hariç tutuluyor. Regresyon testleri
   validate fixture'ına eklendi.
2. **audit.mjs SSRF (yüksek):** redirect'ler manuel takip ediliyor, her hop'ta
   şema + özel-host kontrolü ve best-effort DNS ön kontrolü yapılıyor;
   oktallı/hex IPv4 formları reddediliyor.
3. **gate.mjs yayın kararı:** `Verdict:` satırı `docs/quality-gate.md`'den
   okunuyor; kayıtlı PASS → exit 0, kayıtlı FAIL → exit 1, karar yok → exit 3.
   `releaseVerdict` artık JSON'a yazılıyor; rapor atomik yazılıyor.
4. **Kanonik proje tipleri:** SKILL.md, intake ve stages.md aynı listeyi
   kullanıyor (static, portfolio, brochure, blog, corporate, e-commerce, saas,
   documentation, community, web app, other); `skip` statüsü belgelendi.
5. **frontend-report.md** gate'in zorunlu listesine (14 dosya), final gate
   Inputs ve checklist §1'e eklendi.
6. **TDD ad çakışması:** bootstrap zaten yalnızca superpowers'dan kuruyor;
   README'ye manuel `--skill '*'` kurulumundaki çakışma notu eklendi.
7. **audit crawl:** sitemap URL'leri keşfi tohumluyor (index bir seviye
   açılıyor), genişlik öncelikli crawl derin sayfaları da denetliyor;
   tırnaksız href, `<title>` regex ve `<style>` temizliği düzeltildi.
8. **.gitignore** tutarlı hâle getirildi: girdiler (brief, plan) takip edilir,
   üretilen çıktılar ignore'lu; şablon olduğu açıkça belirtildi.
9. **README** pin güncelleme prosedürü `packageSource()` türetmesine göre
   güncellendi.
10. **bootstrap timeout:** süreç grubu öldürülerek yetim npx torunu önlendi.
11. **validate:** AGENTS.md ürün adı sayıma dahil; 11. kontrol regex'leri
    boşluk değişimlerine tolerant; risk yüzeyi `node:dns` kapsıyor;
    `e-commerce` proje tipi beyaz listede.
12. **ozet.md → SUMMARY.md** olarak yeniden adlandırıldı (İngilizce dosya adı
    kuralı) ve yanlış iddialar düzeltildi.
13. **CI + otomatik regresyon (2026-11-16, ikinci tur):** GitHub Actions
    iş akışı her push/PR'da öz-denetimi Node 22 ve 24'te, Ubuntu/Windows/macOS
    üzerinde çalıştırır (2026-12-28'den itibaren); manuel
    yerel-sunucu audit testleri (SSRF reddi, BFS crawl, robots, redirect)
    validate fixture'ına taşındı ve ağa çıkmadan otomatik çalışır.

Doğrulama: `node scripts/validate.mjs` → 12/12 PASS (fixture regresyonları
dahil); gate için 8, audit için yerel sunuculu 4 senaryo testi elle çalıştırıldı
ve tümü beklendiği gibi sonuçlandı.

---

## 16. 2026-12-28 ikinci denetim düzeltmeleri

1. **Global yol çelişkisi (kritik):** CLI pini `skills@1.12.2`'ye güncellendi;
   bootstrap `AGENTS` tablosu, `commands/webmaster.md` ve README uyumluluk
   tablosu aynı yolları kullanıyor (claude-code `~/.claude/skills`, continue
   `~/.continue/skills`, diğerleri/universal `~/.agents/skills`). Global
   universal kurulumu izole bir HOME ile pinli CLI'da denendi ve bootstrap
   raporu kurulumu doğruladı.
2. **audit.mjs redirect kopya sayfa (kritik):** Redirect'ler son URL'ye
   katlanıyor; kök URL'si yönlendirilen sitede sahte `title-duplicate` hatası
   oluşmuyor. Regresyon fixture sunucusuna eklendi.
3. **gate.mjs filtreleri:** Küçük harfli "placeholder" artık geçer; `docs/`
   altındaki diğer `.md` dosyaları (handoffs, runbooks) işaret taramasına girer;
   `status: pending` ve `status: in progress` yapısal FAIL sayılır;
   `- **Project type:** static` biçimi tanınır. Hepsi validate
   regresyonlarıyla korunuyor.
4. **Belge hizalamaları:** SUMMARY sayıları güncellendi; README "25 skills"
   notu, Kimi dizini, `/webmaster` giriş satırı açıklaması, `stages.md` proje
   tipleri ve `website-master` Phase 1/Phase 6 kapıları hizalandı; release
   audit dosyası (`docs/seo-audit-release.json`) gate çıktılarına eklendi.
5. **Doğrulama:** `node scripts/validate.mjs` → 12/12 PASS;
   `node scripts/generate-commands.mjs --check` → 17 dosya OK.

---

## 17. 2026-12-28 üçüncü denetim düzeltmeleri

1. **`ledger-rule.md` kurulumu (yüksek):** `skills/shared/ledger-rule.md`
   `skills/website-master/ledger-rule.md` olarak taşındı. CLI yalnızca beceri
   klasörlerini kopyaladığı için `shared/` kurulmuyordu ve 10 dosyanın
   `../shared/ledger-rule.md` göndermesi kırıktı. Artık `website-master`
   becerisiyle birlikte kuruluyor; göndermeler `../website-master/ledger-rule.md`
   (website-master içinden `ledger-rule.md`) oldu. Yerel yol kurulumuyla
   kurulu kopyada kırık gönderme kalmadığı doğrulandı.
2. **audit.mjs bağlantı grafiği:** Crawl sırasında redirect kaynakları son
   URL'ye eşleniyor (`alias`), grafik kenarları bu eşlemeyle kuruluyor. `/old`
   → 301 `/new` bağlantısı olan sitede sahte `orphan-page`, hayalet `/old`
   düğümü ve yanlış derinlik oluşmuyor. Validate fixture sunucusuna regresyon
   eklendi.
3. **gate.mjs yayın kararı:** `**Verdict:** PASS`, `- **Verdict:** PASS`,
   `Verdict: **PASS**` ve `| Verdict | PASS |` biçimleri okunuyor;
   doldurulmamış `**Verdict: PASS | FAIL**` şablonu artık karar sayılmıyor
   (`releaseVerdict: null`, exit 3).
4. **gate.mjs aşama durumları:** Yalnızca `done` ve gerekçeli `skip` geçer;
   `todo`, `not started`, `wip`, `complete`, `skipped` ve gerekçesiz `skip`
   dâhil diğer her değer yapısal FAIL. `skip` için `evidence:` alanı tek başına
   gerekçe sayılmaz.
5. **gate.mjs belirteçleri:** `TODO:`, `PLACEHOLDER`, `FIXME`, `XXX:` yalnızca
   büyük harfle belirteç sayılır; küçük harfli "placeholder" ve "todo:" düz
   metin geçer. `TBD` ve `lorem ipsum` her harf durumunda aranır. Kural
   `stages.md` ve `final-quality-gate/SKILL.md` içinde açıkça yazılı.
6. **Belge ve tutarlılık:** SUMMARY satır sayıları güncellendi;
   `final-quality-gate/SKILL.md` gate çağrısı agent klasörünü README tablosuna
   yönlendiriyor; `validate.mjs` artık kullanılmayan `SUPPORT_DIRS` istisnasını
   taşımıyor.
7. **Doğrulama:** `node scripts/validate.mjs` → 12/12 PASS;
   `node scripts/generate-commands.mjs --check` → 17 dosya OK; pinli
   `skills@1.12.2` ile kurulumda `website-master/ledger-rule.md` mevcut ve
   kırık gönderme 0.

---

## 18. 2026-12-28 dördüncü tur — aşamalı kurulum ve sıkıştırma

1. **Aşamalı bağımlılık kurulumu:** `bootstrap.mjs` artık `--stage <id>` alır.
   `STAGES` sabit listedir (`core`, `0`/`intake`, `1`/`plan`, `delegation`,
   `2`/`ia`, `3`/`design`, `4`/`frontend`, `5`/`backend`, `6`/`seo`,
   `7`/`performance`, `8`/`security`, `9`/`legal`, `10`/`testing`,
   `11`/`deploy`, `12`/`monitoring`). `--stage` yalnızca `PACKAGES` içindeki
   skill'leri seçer; skill ekleyemez, pin değiştiremez. Dış skill gerektirmeyen
   aşama (`2`, `6`, `9`) rapor modunda hiçbir şey eksik demeden `0` döner.
   `--stage` verilmezse davranış eskisi gibi tüm zorunlu skill'lerdir.
   Gerçek kurulum testi: `--yes --stage core` yalnızca 3 skill kurdu
   (`brainstorming`, `writing-plans`, `planning-and-task-breakdown`).
2. **`/webmaster` komutu:** artık `--stage core` ile yalnızca ilk çalıştırma
   setini kurar; diğer aşama skill'leri o aşama başladığında onayla kurulur.
   `generate-commands.mjs` açıklaması ve 17 üretilmiş dosya yenilendi.
3. **Belgeler:** aşama/`--stage` tablosu ve faz kuralları `stages.md` içine
   taşındı (istek üzerine yüklenir); `website-master/SKILL.md` yalnız sözleşmeyi
   tutar. `AGENTS.md`, `README.md`, `stages.md`, `SUMMARY.md` aşamalı akışa göre
   güncellendi.
4. **Gövde sıkıştırması (kural kaybı yok):** sekiz `SKILL.md` toplamı 61,3K
   karakterden 51,4K'ya (~%16) ve 1.194 satırdan 980 satıra indi;
   `website-master` 10,2K → 7,5K (~%26). `start` içindeki kopya aşama tablosu
   kaldırıldı, `stages.md`'ye işaret eder. Tüm eşikler, dosya adları, çıkış
   kodları ve onay kuralları korundu.
5. **Validate:** check 11 artık `STAGES` güvenlik değişmezlerini (skill'ler
   zorunlu `PACKAGES` listesinin alt kümesi, her zorunlu skill bir aşamadan
   erişilebilir, kimlikler tekil) ve çalışma zamanı davranışını (`--stage 6` →
   0, bilinmeyen aşama → 64, `--stage testing --json` yalnız iki skill) test
   eder. `node scripts/validate.mjs` → 12/12 PASS;
   `node scripts/generate-commands.mjs --check` → 17 dosya OK.

---

## 19. 2026-12-28 beşinci tur — kaliteyi bir üst seviyeye taşıyan düzeltmeler (1-4)

1. **Yayın kapısı raporu artık doğrulanıyor (`gate.mjs`):** `quality-gate.md`
   yalnız `**Verdict: PASS**` satırıyla PASS sayılmaz. Verdict varsa beş şablon
   bölümü (`## Blockers`, `## Stage results`, `## Accepted risks`,
   `## Manual steps still open`, `## Release approval`) aranır. PASS için
   `Approved by:` değeri kayıtlı olmalı; `pending`, `<name / pending>`, `TBD`,
   boş değer kabul edilmez (düz, kalın, liste veya `| Approved by | ad |`
   satırı geçerli). Eksik bölüm veya onaysız PASS yapısal FAIL'dir (exit `1`)
   ve JSON'da `releaseVerdict` `null` kalır. FAIL raporu onay istemez.
2. **Bootstrap çıkış kodları sözleşmeyle hizalı:** rapor modunda agent
   belirsizken zorunlu paket eksikse artık `0` değil `1` döner (eksik yoksa
   `0`). Kurulum sonrası doğrulama başarısızsa ("Could not confirm after
   install") artık `0` değil `1` döner. `--yes` ile belirsiz agent yine `2`.
3. **Node 22+ ve üç işletim sistemli CI:** Node 18 ve 20 desteği bitmiştir;
   alt sınır Node.js 22. CI matrisi Node 22 ve 24 × Ubuntu, Windows, macOS
   (6 iş). Script'ler eski Node'da `2` ile çıkıp sürümü söyler. README, AGENTS,
   `commands/webmaster.md` ve üretilmiş 17 komut dosyası güncellendi.
4. **Aşama tablosu senkron kontrolü (validate check 13):** `stages.md`
   §Bootstrap stages tablosu ve README bağımlılık tablosunun yeni `--stage`
   sütunu, `STAGES` ile karşılaştırılır: bilinmeyen aşama kimliği, karışık
   satır, eksik/fazla skill, yanlış aşamaya yazılmış skill, opsiyonel
   `impeccable` satırına aşama kimliği verilmesi, eksik satır yakalanır.
   Altı mutasyon self-testi checker'ın gerçekten yakaladığını kanıtlar.
5. **Regresyonlar (`validate.mjs`):** çıplak verdict, beş bölümün her biri
   eksik, beş geçersiz onay biçimi, tablo satırı onayı, onaysız FAIL, dekorlu
   verdict biçimleri ve doldurulmamış şablon test edilir. `node
   scripts/validate.mjs` → 13/13 PASS; `node scripts/generate-commands.mjs
   --check` → 17 dosya OK. Yerel bootstrap probları: belirsiz agent rapor `1`,
   kurulum `2`, `--stage 6` `0`, bilinmeyen aşama `64`.
