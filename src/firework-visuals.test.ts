import { describe, expect, it } from 'vitest'
import { injectSparkSizeAttribute } from './firework-visuals'

describe('spark size shader injection', () => {
  it('uses a real newline after the common include', () => {
    const source = '#include <common>\nvoid main() { gl_PointSize = size; }'
    const result = injectSparkSizeAttribute(source)
    expect(result).toContain('#include <common>\nattribute float aSparkSize;')
    expect(result).not.toContain('\\\\nattribute float aSparkSize;')
    expect(result).toContain('gl_PointSize = size * aSparkSize;')
  })

  it('fails clearly if Three.js changes the expected shader anchor', () => {
    expect(() => injectSparkSizeAttribute('void main() {}')).toThrow('missing the common include')
  })
})
