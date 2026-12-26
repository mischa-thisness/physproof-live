// Example programs of #lab/core.

const PRINT = `
# Sends the text at a0, up to a zero byte.
# Whatever is stored at 0x10000000 is sent.
print:
    li   t1, 0x10000000
next_char:
    lbu  t0, 0(a0)
    beqz t0, printed
    sb   t0, 0(t1)
    addi a0, a0, 1
    j    next_char
printed:
    ret
`;

export const PROGRAMS = Object.freeze([
  {
    key: 'hello',
    label: 'Hello',
    source: `# Prints a text and stops.
    la   a0, text
    call print
    wfi                 # stops the processor
${PRINT}
text: .asciz "Hello from a circuit with a proof.\\n"
`,
  },
  {
    key: 'sierpinski',
    label: 'Sierpinski triangle',
    source: `# Each row is one 64-bit register. The next row is (row << 1) xor (row >> 1).
    li   s0, 0x10000000     # UART
    li   s1, 1
    slli s1, s1, 31         # the first row has one point
    li   s2, 32             # rows
row:
    li   s3, 63             # column
column:
    srl  t0, s1, s3
    andi t0, t0, 1
    li   t1, ' '
    beqz t0, send
    li   t1, '*'
send:
    sb   t1, 0(s0)
    addi s3, s3, -1
    bgez s3, column
    li   t1, '\\n'
    sb   t1, 0(s0)
    slli t2, s1, 1
    srli t3, s1, 1
    xor  s1, t2, t3
    addi s2, s2, -1
    bnez s2, row
    wfi
`,
  },
  {
    key: 'mandelbrot',
    label: 'Mandelbrot set',
    source: `# The Mandelbrot set. There is no multiplier: 'times' adds and shifts.
# Numbers have 10 binary places.
.equ FOUR, 4096             # 4 * 2^10
.equ LIMIT, 40
    li   s0, 0x10000000     # UART
    li   s1, -1150          # imaginary part of c
line:
    li   s2, -2150          # real part of c
point:
    li   s3, 0              # z = s3 + i s4
    li   s4, 0
    li   s5, 0              # steps
step:
    mv   a0, s3
    mv   a1, s3
    call times
    mv   s6, a2             # square of the real part
    mv   a0, s4
    mv   a1, s4
    call times
    mv   s7, a2             # square of the imaginary part
    add  t0, s6, s7
    li   t1, FOUR
    bgt  t0, t1, draw       # |z| > 2: the point is outside
    mv   a0, s3
    mv   a1, s4
    call times
    slli s4, a2, 1
    add  s4, s4, s1
    sub  s3, s6, s7
    add  s3, s3, s2
    addi s5, s5, 1
    li   t0, LIMIT
    blt  s5, t0, step
draw:
    la   t0, shades
    srai t1, s5, 2
    add  t0, t0, t1
    lbu  t0, 0(t0)
    sb   t0, 0(s0)
    addi s2, s2, 48
    li   t0, 700
    blt  s2, t0, point
    li   t0, '\\n'
    sb   t0, 0(s0)
    addi s1, s1, 100
    li   t0, 1160
    blt  s1, t0, line
    wfi

# a2 = a0 * a1, with 10 binary places
times:
    li   a2, 0
    bgez a1, bits
    neg  a0, a0
    neg  a1, a1
bits:
    andi t0, a1, 1
    beqz t0, skip
    add  a2, a2, a0
skip:
    slli a0, a0, 1
    srli a1, a1, 1
    bnez a1, bits
    srai a2, a2, 10
    ret

shades: .ascii " .,:;=+*%#@"
`,
  },
  {
    key: 'fibonacci',
    label: 'Fibonacci numbers',
    source: `# Prints Fibonacci numbers up to the largest one that fits into 64 bits.
    li   s0, 0x10000000     # UART
    li   s1, 0
    li   s2, 1
again:
    mv   a0, s1
    call decimal
    add  t0, s1, s2
    mv   s1, s2
    mv   s2, t0
    bgeu s2, s1, again      # until the sum wraps around
    mv   a0, s1
    call decimal
    wfi

# Prints a0. Without a divider: subtract powers of ten and count.
decimal:
    la   t1, powers
    li   t2, 0              # has a digit been printed?
digit:
    ld   t3, 0(t1)
    li   t4, '0'
subtract:
    bltu a0, t3, counted
    sub  a0, a0, t3
    addi t4, t4, 1
    li   t2, 1
    j    subtract
counted:
    beqz t2, leading_zero
    sb   t4, 0(s0)
leading_zero:
    addi t1, t1, 8
    li   t5, 10
    bne  t3, t5, digit
    addi a0, a0, '0'        # the last digit
    sb   a0, 0(s0)
    li   t4, '\\n'
    sb   t4, 0(s0)
    ret

.align 3
powers:
    .dword 10000000000000000000, 1000000000000000000, 100000000000000000
    .dword 10000000000000000, 1000000000000000, 100000000000000, 10000000000000
    .dword 1000000000000, 100000000000, 10000000000, 1000000000, 100000000
    .dword 10000000, 1000000, 100000, 10000, 1000, 100, 10
`,
  },
  {
    key: 'edges',
    label: 'Unaligned and out of memory',
    source: `# The memory has eight banks of bytes, so an unaligned access takes no extra cycle.
    la   s1, data
    li   t0, 0x1122334455667788
    sd   t0, 3(s1)          # an odd address
    ld   t1, 3(s1)
    lw   t2, 5(s1)
    lh   t3, 9(s1)          # the sign fills the upper bits
    lbu  t4, 10(s1)
    li   s2, 0x80010000     # the first address after the 64 KB
    lb   t5, -1(s2)         # the last byte still works
    lb   t6, 0(s2)          # stops here: no memory
    wfi
.align 3
data: .zero 16
`,
  },
  {
    key: 'multiply',
    label: 'An instruction it lacks',
    source: `# The processor has no multiplier. It stops before the instruction and changes nothing.
    li   a0, 6
    li   a1, 7
    .word 0x02b50533        # mul a0, a0, a1
    wfi
`,
  },
]);
