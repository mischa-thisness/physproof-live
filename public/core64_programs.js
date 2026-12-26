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
    key: 'pi',
    label: '200 digits of pi',
    source: `# Prints 200 digits of pi with whole numbers only (the spigot of Rabinowitz and Wagon).
# Every four digits take one pass over the table, with four
# multiplications or divisions per entry.
.equ TERMS, 700             # 14 entries for every 4 digits
    li   s0, 0x10000000     # UART
    la   s1, table
    li   s4, 10000
    li   s5, '.'            # printed after the first digit
    li   s6, 0              # digits in this line

    li   t0, 2000
    li   t1, TERMS
    mv   t2, s1
fill:
    sw   t0, 0(t2)
    addi t2, t2, 4
    addi t1, t1, -1
    bgez t1, fill

    li   s2, TERMS          # entries that still matter
    li   s3, 0              # four digits that wait for a carry
group:
    li   a0, 0
    mv   t1, s2
    slli t2, s2, 1
entry:
    slli t3, t1, 2
    add  t3, t3, s1
    lw   t4, 0(t3)
    mul  t4, t4, s4
    add  a0, a0, t4
    addi t2, t2, -1
    remu t5, a0, t2
    sw   t5, 0(t3)
    divu a0, a0, t2
    addi t2, t2, -1
    addi t1, t1, -1
    beqz t1, print
    mul  a0, a0, t1
    j    entry

print:
    divu a1, a0, s4
    add  a1, a1, s3
    remu s3, a0, s4
    li   t0, 1000
digit:
    divu t1, a1, t0
    remu a1, a1, t0
    addi t1, t1, '0'
    sb   t1, 0(s0)
    beqz s5, no_point
    sb   s5, 0(s0)
    li   s5, 0
no_point:
    li   t1, 10
    divu t0, t0, t1
    bnez t0, digit

    addi s6, s6, 4
    li   t1, 40
    blt  s6, t1, same_line
    li   t1, '\\n'
    sb   t1, 0(s0)
    li   s6, 0
same_line:
    addi s2, s2, -14
    bgtz s2, group
    wfi

.align 2
table:                      # the entries go behind the program
`,
  },
  {
    key: 'mandelbrot',
    label: 'Mandelbrot set',
    source: `# The Mandelbrot set. Numbers have 10 binary places, so a product needs a shift by 10.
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
    mul  s6, s3, s3         # square of the real part
    srai s6, s6, 10
    mul  s7, s4, s4         # square of the imaginary part
    srai s7, s7, 10
    add  t0, s6, s7
    li   t1, FOUR
    bgt  t0, t1, draw       # |z| > 2: the point is outside
    mul  s4, s3, s4
    srai s4, s4, 10
    slli s4, s4, 1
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

shades: .ascii " .,:;=+*%#@"
`,
  },
  {
    key: 'fibonacci',
    label: 'Fibonacci numbers',
    source: `# Prints Fibonacci numbers up to the largest one that fits into 64 bits.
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

# Prints a0. The digits come from the right, so they go into a buffer first.
decimal:
    li   t0, 0x10000000     # UART
    la   t1, line_end
    li   t2, 10
digit:
    remu t3, a0, t2
    divu a0, a0, t2
    addi t3, t3, '0'
    addi t1, t1, -1
    sb   t3, 0(t1)
    bnez a0, digit
send:
    lbu  t3, 0(t1)
    beqz t3, sent
    sb   t3, 0(t0)
    addi t1, t1, 1
    j    send
sent:
    ret

buffer: .zero 20            # the largest number has 20 digits
line_end: .asciz "\\n"
`,
  },
  {
    key: 'division',
    label: 'Division by zero',
    source: `# On RISC-V a division never stops the program. The results are in the registers below.
    li   s0, 7
    li   s1, 0
    div  a0, s0, s1         # 7 / 0 gives -1: all 64 bits are 1
    rem  a1, s0, s1         # the remainder is the first number: 7
    li   s2, 1
    slli s2, s2, 63         # the smallest signed number, -2^63
    li   s3, -1
    div  a2, s2, s3         # 2^63 does not fit into 64 bits: the result is -2^63 again
    rem  a3, s2, s3         # 0
    li   s4, -7
    li   s5, 2
    div  a4, s4, s5         # -3: rounded towards zero
    rem  a5, s4, s5         # -1: the sign of the first number
    mulh a6, s2, s2         # the upper 64 bits of 2^126
    wfi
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
    key: 'emulate',
    label: 'Teach it an instruction',
    source: `# RISC-V has an optional instruction that counts the ones in a number.
# This circuit lacks it, so the word causes an exception. The handler
# below does the work, and the program goes on as if the circuit had it.
.equ COUNT_ONES, 0x60251513 # cpop a0, a0
    la   t0, handler
    csrw mtvec, t0          # where to go at an exception
    la   s1, numbers
next:
    ld   s2, 0(s1)
    beqz s2, done
    mv   a0, s2
    call decimal
    la   a0, has
    call print
    mv   a0, s2
    .word COUNT_ONES
    call decimal
    la   a0, ones
    call print
    addi s1, s1, 8
    j    next
done:
    wfi

handler:                    # may change only t0 to t2 and a0
    csrr t0, mcause
    li   t1, 2              # 2: not an instruction of this circuit
    bne  t0, t1, give_up
    csrr t0, mtval          # the word that caused it
    li   t1, COUNT_ONES
    bne  t0, t1, give_up
    li   t0, 0
bit:
    beqz a0, counted
    addi t1, a0, -1
    and  a0, a0, t1         # clears the lowest one
    addi t0, t0, 1
    j    bit
counted:
    mv   a0, t0
    csrr t0, mepc
    addi t0, t0, 4          # go on behind the word
    csrw mepc, t0
    mret
give_up:
    wfi
${PRINT}
decimal:                    # prints a0
    li   t0, 0x10000000
    la   t1, buffer_end
    li   t2, 10
digit:
    remu t3, a0, t2
    divu a0, a0, t2
    addi t3, t3, '0'
    addi t1, t1, -1
    sb   t3, 0(t1)
    bnez a0, digit
send:
    lbu  t3, 0(t1)
    beqz t3, sent
    sb   t3, 0(t0)
    addi t1, t1, 1
    j    send
sent:
    ret

has:    .asciz " has "
ones:   .asciz " ones\\n"
buffer: .zero 20
buffer_end: .byte 0
.align 3
numbers: .dword 7, 255, 1000, 123456789, 18446744073709551615, 0
`,
  },
  {
    key: 'causes',
    label: 'Six exceptions',
    source: `# Causes six exceptions. The handler prints the cause of each one and goes on behind it.
    la   t0, handler
    csrw mtvec, t0
    li   s0, 0x10000000     # UART
    li   s1, 0x20000000     # no memory there
    ecall                   # b: call to the system
    ebreak                  # 3: breakpoint
    .word 0                 # 2: not an instruction
    ld   a0, 0(s1)          # 5: load without memory
    sd   a0, 0(s1)          # 7: store without memory
    j    . + 6              # 0: jump to an address that is not a multiple of 4
    csrr a1, mcycle         # instructions that were started
    csrr a2, minstret       # instructions that were finished
    sub  a3, a1, a2
    addi a3, a3, 1          # 6 exceptions; minstret was read one instruction later
    wfi

handler:
    csrr t0, mcause
    la   t1, digits
    add  t1, t1, t0
    lbu  t1, 0(t1)
    sb   t1, 0(s0)
    li   t1, '\\n'
    sb   t1, 0(s0)
    csrr t0, mepc
    addi t0, t0, 4
    csrw mepc, t0
    mret

digits: .ascii "0123456789abcdef"
`,
  },
  {
    key: 'isolation',
    label: 'Protected memory',
    source: `# The protection test of the project's own operating system, word for word.
# A program in user mode tries to read a secret, and the circuit refuses.
    auipc t0, 2
    csrw mepc, t0           # the user program starts at 0x80002000
    auipc t0, 1
    li   t1, 0xa5
    sb   t1, -8(t0)         # the secret, at 0x80001000
    auipc t0, 0
    addi t0, t0, handler - . + 4
    csrw mtvec, t0
    lui  t0, 0x20000        # four areas of 4 KB, one behind the other
    addi t0, t0, 0x1ff
    csrw pmpaddr0, t0       # 0x80000000: this code
    addi t0, t0, 0x400
    csrw pmpaddr1, t0       # 0x80001000: the vault
    addi t0, t0, 0x400
    csrw pmpaddr2, t0       # 0x80002000: the user program
    addi t0, t0, 0x400
    csrw pmpaddr3, t0       # 0x80003000: its data
    lui  t0, 0x4dce9
    addi t0, t0, -0x3f4
    slli t0, t0, 1          # 0x9b9d1818, a byte for each area:
    csrw pmpcfg0, t0        # nothing, nothing, read and run, read and write
    csrc mstatus, t0        # clears MPP too: mret goes to user mode
    li   t0, 0              # the user program must not see these values
    li   t1, 0
    mret

handler:
    csrr t0, mcause
    addi t0, t0, -5         # 5: load that is not allowed
    bnez t0, stop
    lui  a0, 0x10000        # UART
    li   a1, 'P'
    sb   a1, 0(a0)
    li   t0, 'M'
    sb   t0, 0(a0)
    sb   a1, 0(a0)
    li   a1, '_'
    sb   a1, 0(a0)
    li   a1, 'O'
    sb   a1, 0(a0)
    li   a1, 'K'
    sb   a1, 0(a0)
    li   a1, '\\n'
    sb   a1, 0(a0)
stop:
    wfi
    j    stop

.balign 0x2000              # the user program
    auipc a0, 0xfffff       # 0x80001000
    lb   a1, 0(a0)          # refused: goes to the handler
    j    . - 4
`,
  },
  {
    key: 'microkernel',
    label: 'A tiny kernel',
    source: `# The microkernel of the project's own operating system, word for word.
# A user program may ask it for two things: print a byte, and encrypt one
# byte with a secret key that works only once.
    auipc t0, 2
    csrw mepc, t0           # the user program starts at 0x80002000
    auipc t0, 1
    li   t1, 0xa5
    sb   t1, -8(t0)         # 0x80001000: a secret that nobody may read
    li   t1, 0x5a
    sb   t1, 0(t0)          # 0x80001008: the key
    li   t1, 3
    sb   t1, 8(t0)          # 0x80001010: rights, 1 = print, 2 = encrypt
    auipc t0, 0
    addi t0, t0, handler - . + 4
    csrw mtvec, t0
    lui  t0, 0x20000        # four areas of 4 KB, one behind the other
    addi t0, t0, 0x1ff
    csrw pmpaddr0, t0       # 0x80000000: this code
    addi t0, t0, 0x400
    csrw pmpaddr1, t0       # 0x80001000: the vault
    addi t0, t0, 0x400
    csrw pmpaddr2, t0       # 0x80002000: the user program
    addi t0, t0, 0x400
    csrw pmpaddr3, t0       # 0x80003000: its data
    lui  t0, 0x4dce9
    addi t0, t0, -0x3f4
    slli t0, t0, 1          # 0x9b9d1818, a byte for each area:
    csrw pmpcfg0, t0        # nothing, nothing, read and run, read and write
    csrc mstatus, t0        # clears MPP too: mret goes to user mode
    li   t0, 0              # the user program must not see these values
    li   t1, 0
    mret

handler:
    csrr t0, mcause
    addi t0, t0, -8         # 8: call from user mode
    bnez t0, not_a_call
    csrr t0, mepc
    addi t0, t0, 4
    csrw mepc, t0           # go on behind the ecall
    auipc t0, 1             # the vault, a bit behind its start
    addi t1, a7, -1         # a7 = 1: print the byte in a0
    bnez t1, encrypt
    lbu  t0, -0x7c(t0)
    andi t0, t0, 1
    beqz t0, refuse
    lui  t0, 0x10000        # UART
    sb   a0, 0(t0)
    li   a0, 0
back:
    li   t0, 0
    mret
encrypt:
    addi t1, t1, -1         # a7 = 2: encrypt the byte in a0
    bnez t1, refuse
    lbu  t1, -0x7c(t0)
    andi t1, t1, 2
    beqz t1, refuse
    lbu  t1, -0x7c(t0)
    andi t1, t1, -3
    sb   t1, -0x7c(t0)      # takes the right away
    lbu  t1, -0x84(t0)      # reads the key
    sb   zero, -0x84(t0)    # and deletes it
    andi a0, a0, 0xff
    xor  a0, a0, t1
clean:
    li   t1, 0
    j    back
refuse:
    li   a0, -1
    j    clean
not_a_call:
    addi t0, t0, 3          # 5: load that is not allowed
    bnez t0, stop
    lui  a0, 0x10000
    li   a1, '_'
    sb   a1, 0(a0)
    li   a1, 'O'
    sb   a1, 0(a0)
    li   a1, 'K'
    sb   a1, 0(a0)
    li   a1, '\\n'
    sb   a1, 0(a0)
stop:
    wfi
    j    stop

.balign 0x2000              # the user program
    li   a7, 2
    li   a0, 9
    ecall                   # encrypts 9: the answer is 'S'
    li   a7, 1
    ecall                   # prints it
    li   a0, 'Y'
    ecall
    li   a0, 'S'
    ecall
    auipc a0, 0xfffff
    lb   a1, -0x24(a0)      # reads the secret: refused
    j    . - 4
`,
  },
  {
    key: 'translation',
    label: 'What it lacks',
    source: `# satp switches on address translation for user mode.
# This circuit does not have that yet, so it stops there.
    la   t0, program
    csrw mepc, t0
    li   t0, 0x1f
    csrw pmpcfg0, t0        # allow everything
    li   t0, -1
    csrw pmpaddr0, t0       # everywhere
    li   t0, 0x8000000000080001
    csrw satp, t0           # page table at 0x80001000
    li   t0, 0x1800
    csrc mstatus, t0        # MPP = 0: mret goes to user mode
    mret
program:
    li   a0, 1              # does not run
    wfi
`,
  },
]);
