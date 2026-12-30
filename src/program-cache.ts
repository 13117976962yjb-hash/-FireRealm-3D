/**
 * 每发烟花放完会销毁自己的材质，three.js 随即丢掉编译好的着色器，下一发又要重新编译，
 * 手机上就是一次明显的卡顿。这里给每个编译好的程序多记一次引用，让它一直保留。
 * 程序种类是固定的几种，不会越积越多。
 */
export function pinPrograms(programs: ReadonlyArray<{ usedTimes: number }> | null, pinned: WeakSet<object>): number {
  let added = 0
  for (const program of programs ?? []) {
    if (pinned.has(program)) continue
    pinned.add(program)
    program.usedTimes++
    added++
  }
  return added
}
