import { S3Client } from "@aws-sdk/client-s3";

/*
 * オブジェクトストレージ(さくらのオブジェクトストレージ、S3 互換)のクライアント。
 * プロセスで 1 つだけ作り、OGP 画像の用意とアイコン画像のアップロードで使い回す。
 *
 * 呼ぶたびに new S3Client() をしてはいけない。クライアントごとに専用の接続の置き場
 * (http.Agent)ができ、使い終わった接続が待機状態のまま、相手が閉じるまで残る。
 * Node の AsyncLocalStorage は、接続を作ったときの文脈をその接続に持たせるので、
 * 残った接続の数だけ、終わった要求(ページの描画)のデータも解放されない。
 *
 * 以前の ogStorage はページを描くたびに作っていて、ワーカーのメモリが増え続けていた
 * (2027-01-03 の手元の再現: 同時 2 本で接続が 884 本・heapUsed 645MB になり、
 * 本番と同じヒープ上限 256MB では約 35 秒で落ちた。使い回すと接続 4 本・255MB)。
 */
let client: S3Client | null = null;

export function getObjectStorageClient(): S3Client {
  client ??= new S3Client({
    region: process.env.SAKURA_OBJECTSTORAGE_REGION,
    endpoint: process.env.SAKURA_OBJECTSTORAGE_ENDPOINT,
    credentials: {
      accessKeyId: process.env.SAKURA_OBJECTSTORAGE_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.SAKURA_OBJECTSTORAGE_SECRET_ACCESS_KEY || "",
    },
  });

  return client;
}
