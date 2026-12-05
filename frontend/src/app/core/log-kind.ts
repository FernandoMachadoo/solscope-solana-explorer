export type LogKind = 'invoke' | 'success' | 'failed' | 'log';

const PROGRAM = /^Program [1-9A-HJ-NP-Za-km-z]{32,44} /.source;
const INVOKE = new RegExp(PROGRAM + /invoke \[\d+\]$/.source);
const SUCCESS = new RegExp(PROGRAM + /success$/.source);
const FAILED = new RegExp(PROGRAM + /failed\b/.source);
// Só mensagens de falha do runtime ou do Anchor: a palavra "error" solta aparece em logs normais
const FAILURE_MESSAGE =
  /^(Program failed to complete\b|Program log: (AnchorError\b|Error:|panicked at\b))/;

export function logKind(line: string): LogKind {
  if (INVOKE.test(line)) return 'invoke';
  if (SUCCESS.test(line)) return 'success';
  return FAILED.test(line) || FAILURE_MESSAGE.test(line) ? 'failed' : 'log';
}
