// AI エージェント連携のアクセスキー(core-apiserver の個人用アクセストークン)。
// 設計は core-apiserver の adr/personal-access-token-and-mcp.md。画面の表記は「アクセスキー」。

export type ApiTokenType = {
  id: string;
  // 利用者が付けた名前(預け先のサービス名など)
  name: string;
  // キーの末尾4文字。手元のキーと見比べて、どれかを見分けるためのもの
  token_hint: string;
  created_at: string;
  expires_at: string;
  // 期限が切れているか。上流が応答を作った時点で判定している(端末の時計に頼らない)
  expired: boolean;
  // 最後に使われた日時。一度も使われていなければ null。上流は1時間に1回までしか更新しない
  last_used_at: string | null;
};

export type ApiTokenGetResponseType = {
  // 発行と AI エージェントからの接続が有効か(上流の VSRECORDER_MCP_ENABLED)。
  // 止めている間も、一覧と無効化はできる
  enabled: boolean;
  // 同時に持てる、使えるキーの上限。期限切れは数えない
  limit: number;
  api_tokens: ApiTokenType[];
};

export type ApiTokenCreateRequestType = {
  name: string;
  expires_in_days: number;
};

// 発行の結果。token(キーそのもの)が載るのはこの応答だけで、あとからは取り出せない
export type ApiTokenCreateResponseType = ApiTokenType & {
  token: string;
};
