# 技術選定

この文書は、採用した技術と、その理由を一覧にする。
理由は、ユーザーが述べたものだけを書く。
理由が確認できないものは「理由なし」と書き、推測で補わない。
ADR は使わず、判断の理由もこの文書に書く。

状態の見方は次のとおり。

- 採用済み: `package.json` か設定に入っている。
- 未導入: 決めたが、まだ入っていない。
- 未決: 決めていない。

## 基盤・実行環境

- Cloudflare（採用済み）
  - 個人開発なので、無料枠の広さを重視した。
  - 比較: AWS、Azure、Vercel。
    - AWS は無料枠が 6 か月で切れる。
    - Vercel は上限を超えると 30 日止まる。
    - Cloudflare と Azure は無料枠が同程度。
  - 決め手は、Azure は実務で経験済みなので別のものを使いたかったこと。
  - 保存先（D1、R2、KV）と LLM（Workers AI）も Cloudflare で統一する。
  - 無料枠の数値は 2026-11-23 時点。
- Workers（関数。コンテナは使わない）（採用済み）
  - 選択肢は Workers（関数）と Cloudflare Containers の 2 つ。
  - 理由 1: 重い処理がない。今の要件は LLM API の呼び出しと会話の保存が中心。大量のメモリや CPU、Linux 環境、ネイティブバイナリ、既存のコンテナイメージは今は要らない。
  - 理由 2: 個人開発なので、アイドル時のコストを抑えたい。関数はリクエストがなければ動かない。
  - 根拠（Cloudflare 公式、2026-11-23 確認）:
    - Workers の CPU 時間はネットワーク待ちを数えない。原文: 「Waiting on network requests (such as `fetch()` calls, KV reads, or database queries) does **not** count toward CPU time.」
    - HTTP リクエストの壁時間は無制限で、ストリーミング中も有効。LLM の応答を流す用途と合う。
    - Containers は Workers Paid（月 $5）が前提。
- 単一 Worker（採用済み）
  - SSR、BFF、API を 1 つの Worker に載せる。
- Void（採用済み）
  - デプロイとビルドの基盤。CI/CD 基盤として導入した。
  - 理由は CI/CD 基盤であること。UI ライブラリへの対応の有無は、判断材料にしていない。
  - `void deploy` は、ビルド、D1/KV/R2 の作成、マイグレーション、Worker のアップロードを一括で行う。
  - Void は Node 24.22 以上を要求するため、`mise.toml` で Node 24 に固定する。
  - アプリのデプロイの入口は Void に一本化した（旧方針は `cf` 直接。Void は内部で cf を使う）。アプリ以外の基盤側（Access、DNS、Tunnel などの設定）は `cf` を直接使う。

## フロントエンド

- SolidJS（採用済み）
  - React は仮想 DOM のせいで、再レンダリングの抑制、オーバーヘッド、`useMemo` の多用といった問題がある。
  - AI にそれを正しく書かせるよう統制するのも面倒。だから仮想 DOM のないものにした。
  - 候補は Svelte と SolidJS。関数型プログラミングのイミュータブルの考え方が好きだから、SolidJS にした。
- SSR（採用済み）
  - 認証をサーバー側で行うことが大事。
  - 初回データをサーバーで取れることが大事。
  - SSR を経験したい。
- solid-ui と Tailwind CSS（採用済み）
  - 動作が軽く、パフォーマンスが良い UI ライブラリを選びたかった。MUI などの大きなものより軽い。
  - solid-ui は npm の依存に入れず、必要なコンポーネントだけコピーして使う。
  - solid-ui は Tailwind CSS 前提なので、スタイリングも Tailwind CSS になる。
  - 検討した他の案: Kobalte と生の CSS。Tailwind と自前コンポーネント。
  - 注意: 「軽い」は実測ではない。solid-ui は非公式の移植で、メンテは個人。更新が止まったら、コピー済みのコードを自分で保守する。

## バックエンド・データ

- Hono（採用済み）
  - Start の破壊的変更から API を切り離したかった、という理由で選んだ。
  - 他の理由: ミドルウェア、SSE のヘルパー、テストのしやすさ、Workers 向き、速さ、日本発。
  - 注意: 切り離す対象だった TanStack Start は、今は使っていない。この理由は今も成り立つか、見直す余地がある。
- D1 / R2 / KV（D1 は採用済み。R2、KV は未確認）
  - D1: チャット履歴、会話の一覧。
  - R2: 添付ファイル、画像。
  - KV: ログインセッションの管理。
  - 理由は Cloudflare で統一すること。
- Drizzle ORM（採用済み）
  - スキーマを TypeScript で定義し、API とフロントで型を共有できる。
  - マイグレーションをコードと一緒に履歴に残せる。
  - スキーマは `src/db/schema.ts`、マイグレーションは `void db generate` で `src/db/migrations/` に出す。
  - 製品として Drizzle を選んだ理由は、記録に残っていない。
- valibot（採用済み）
  - zod ではなく valibot を使う。リクエスト検証や環境変数など、入力検証すべてが対象。
  - 理由なし（「採用すると判断した」のみ）。
  - 補足: Standard Schema 互換で、Void に `void/drizzle-valibot` がある。
- SSE（採用済み）
  - LLM の応答を流す方式として一般的だから。Workers AI も Hono も、SSE をそのまま扱える。
  - 未決: 途中停止、切断後の再開、応答の保存のタイミング。
- Workers AI と AI Gateway（LLM の呼び出し）（採用済み）
  - LLM は Workers AI で呼び、呼び出しは AI Gateway 経由にする。使うモデルは決めない。
  - 理由 1: Cloudflare の製品で統一する。
  - 理由 2: 無料枠がある。
    - 「Our free allocation allows anyone to use a total of 10,000 Neurons per day at no charge.」（Workers AI Pricing）
    - 「AI Gateway's core features available today are offered for free」（AI Gateway Pricing）
  - 理由 3: Gateway を経由すると、ログを取れる、使いすぎを防げる、モデルを切り替えやすい。外部プロバイダを呼ぶとコードが変わるので、今後対応できるようにするため経由する。
  - 捨てた案: Gateway なしで Workers AI を直接呼ぶ（ログ、使いすぎ防止、切り替えやすさのため）。外部プロバイダを直接呼ぶ（コードが変わるため）。
- Mastra（採用済み）
  - エージェントワークフローの実装と、AI クライアントを兼ねる。
  - 理由: ワークフローだけでなく AI クライアントとしても使うこと、ワークフローをエージェントワークフローとして扱うこと。
  - 未確認: Void ランタイムとの互換性。
- Modal（Imagine の画像生成、GPU）（提案中）
  - 詳細: [imagine.md](imagine.md)

## 認証

- 認証と組織管理の方針
  - 前提: daneel はエンタープライズ向けを想定する。セットアップユーザーと、そのメンバーの束（組織）が複数ある。
  - Access は入口の関門にとどめる。IdP で本人確認できた人だけを通す、広い Allow ポリシーを 1 つ置く。
  - 組織、セットアップユーザー、メンバーの管理は D1 で行う。誰がどの組織に属し、何を許されるかは、アプリが D1 を見て判定する。ユーザーを D1 に追加するとき、Access の設定は変更しない。
  - 理由 1: 組織を増やしても Access 側の変更をなくす。
    - 組織ごとにルールグループやリストを持つと、組織が増えるたびに設定が増える。
    - 公式の上限（Account limits）は、Rule groups 300、Reusable policies 500、Applications 500、Gateway の Lists 100。「These limits may be increased on Enterprise accounts. To request a limit increase, contact your account team.」
    - D1 で持てば、組織数は Access の上限に左右されない。
  - 理由 2: 組織の管理をアプリの機能にする。許可を Access に持たせると、アプリが Cloudflare の API トークンを持つ必要がある。D1 なら不要。
  - 捨てた案:
    - 組織ごとに Access のルールグループを作る。上限の面で、組織が増えると使えなくなるおそれがある。アプリから Access の API を呼ぶ必要も出る。
    - External Evaluation で D1 を引く。判定用の API が別に要る。判定 API が落ちたときの挙動を確認できていない。原文: 「After the user authenticates with your identity provider, Access sends the user's identity to the external API at **Evaluate URL**.」（External Evaluation rules）
  - 未決: IdP の選定。アプリ側でのユーザーの識別方法（Access が付ける情報の検証を含む）。組織数の見込み。
- Cloudflare Access のパスキー（IdP）（要見直し）
  - 「シークレットは使いたくないので、まずはパスキーにしましょう」
  - Entra ID も GitHub も、Access に繋ぐにはクライアントシークレットが要る。パスキーは Access の設定だけで済む。
  - 注意: 2026-11-06 の changelog で入ったばかりの機能。グループや属性は取れない。
  - 注意: Better Auth（下）を入れる場合、Access をどうするかは未決。
- Better Auth（未導入）
  - 認証を自力で実装するのは負担が大きい。OAuth やパスキーなど、必要な機能を実現できる。
  - Void 管理の認証はフレームワークモードで使えないため、Better Auth を直接組み込む。
  - 未決: Access を残すか外すか、組織・メンバー管理を Better Auth のプラグインで行うか、ログイン方式。
  - 注意: OAuth は `clientSecret` が要るため、「シークレットを使いたくない」と食い違う。パスキーのみならシークレットは不要。

## 開発環境・品質

- aube（パッケージ管理）（採用済み）
  - 理由は 3 点。サプライチェーン攻撃対策、依存解決のスピード、ディスク容量の最適化。
  - mise で入れ、バージョンは 2.10.1 に固定する。
  - `solid-js` は 1.9.20 が `ERR_AUBE_TRUST_DOWNGRADE` で止まったため、1.9.19 以下に固定している。
- oxlint と oxfmt（採用済み）
  - 理由なし。
  - 構成は [directory-structure.md](directory-structure.md) を参照。
- Vitest（ユニットテスト）（未導入）
  - Cloudflare 公式が推奨しているから。
- Flashwright（E2E）（未導入）
  - Playwright より速いから。「Playwright より速いものがあればそれ、なければ Playwright」と言い、確認して OK とした。
  - テストコードは Playwright のままなので、問題が出たら戻せる。速度は作者自身のベンチマークで、第三者の検証はない。
- GitHub Actions による CI と自動デプロイ（採用済み）
  - 継続的にバグ修正や機能追加をして、すぐに本番へ適用していくことが、この時代では大事だから。
  - E2E は、デプロイの前に動かす。
