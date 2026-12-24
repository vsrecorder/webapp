/*
 * クイック記録(/records/quick)の骨格を実体に合わせるための手がかり。undefined は「分からない」。
 */
export type QuickRecordSkeletonHint = {
  // デッキを持っているか。持っていれば「使用デッキ」の欄が出る
  hasDeck?: boolean;
  // すでに記録があるか。あれば、このページは出さずに記録作成(/records/create)へ送る
  hasRecord?: boolean;
};
