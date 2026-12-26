const LAKE_JOB_RE = /^[✔✓⚠ℹ✖]\s*(?:\[\d+\/\d+\]\s*)?(?:\(Optional\)\s+)?(?:Built|Building|Ran|Replayed|Compiling)\s+([\w.'-]+)/;
const LINE_PATH_RE = /^(?:(?:error|warning|info|trace):\s+)?((?:\.?[\w.+-]+[\/\\])*[\w'-]+)\.lean:/;

/** The module that a line of Lean or Lake is about, read from the line itself, or '' if it names none. */
export function moduleOfLeanLine(text: string): string {
  const job = LAKE_JOB_RE.exec(text);
  if (job) return job[1];
  const file = LINE_PATH_RE.exec(text);
  return file
    ? file[1].replace(/\\/g, '/').replace(/^(?:\.\/)*(?:(?:vendor|\.lake\/packages)\/[^/]+\/)?/, '').replace(/\//g, '.')
    : '';
}
