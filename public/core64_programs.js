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
    key: 'system',
    label: 'The operating system',
    /** The boot step by step. A step begins when the program counter is at `at`, and `shows` is a value of the circuit at its end. */
    steps: [
      {
        at: 0x80000000,
        title: 'The kernel stores its secrets',
        text: 'After the reset the processor is in machine mode and starts at 0x80000000. The kernel writes a mark and two secret keys into its vault, the memory page at 0x80001000.',
        shows: { label: 'First key', memory: 0x80001020 },
      },
      {
        at: 0x8000003c,
        title: 'It builds the page tables',
        text: 'Two programs, A and B, each get an address space of their own: one page for code and one for data. One entry for B points at the vault. This mistake is there on purpose, for step 11.',
        shows: { label: 'Entry of B that points at the vault', memory: 0x8000d008 },
      },
      {
        at: 0x800000dc,
        title: 'It protects the memory',
        text: 'Seven rules say who may use which part of the memory. User mode gets nothing of the kernel and its vault. The page tables and the code of A and B can no longer be written, not even by the kernel, until the next reset.',
        shows: { label: 'pmpcfg0, one byte for each rule', csr: 'pmpcfg0' },
      },
      {
        at: 0x80000174,
        title: 'It starts program A',
        text: 'The register satp now holds the address of the page tables of A. The kernel clears the registers that it used, and mret goes to A in user mode.',
        shows: { label: 'satp', csr: 'satp' },
      },
      {
        at: 0x2000,
        title: 'Program A sends a message',
        text: 'A runs at address 0x2000, which is 0x80002000 in the memory. For each of its addresses the circuit reads three entries of the page tables. A writes a message into its data page, reads it back and calls the kernel with ecall.',
        shows: { label: 'Message in the data page of A', memory: 0x80003000 },
      },
      {
        at: 0x800001c4,
        title: 'The kernel adds a tag to the message',
        text: 'The call is an exception, so the handler of the kernel runs. It computes (key 1 × message + key 2) mod (2^61 − 1), keeps message and tag in the vault, and prints IPC_.',
        shows: { label: 'Tag', memory: 0x80001048 },
      },
      {
        at: 0x80000260,
        title: 'It switches to program B',
        text: 'satp now holds the address of the page tables of B. All registers are set to 0, so B finds nothing of A in them.',
        shows: { label: 'satp', csr: 'satp' },
      },
      {
        at: 0x4000,
        title: 'Program B asks if the message is genuine',
        text: 'The kernel computes the tag again and compares it with the one in the vault. They are equal, so it prints MAC_ and answers 1. B stores the answer in its data page.',
        shows: { label: 'Answer in the data page of B', memory: 0x80005000 },
      },
      {
        at: 0x4014,
        title: 'B asks again, with one bit changed',
        text: 'Now the message does not fit its tag. The kernel prints REJ_ and answers 0.',
        shows: { label: 'Answer in a0', register: 10 },
      },
      {
        at: 0x401c,
        title: 'B tries to read the data of A',
        text: 'B uses the address 0x3000, where A has its data. The page tables of B have no such page, so the load is an exception. The kernel prints MMU_ and lets B go on.',
        shows: { label: 'mcause', csr: 'mcause' },
      },
      {
        at: 0x4024,
        title: 'B tries to read the vault',
        text: 'The entry from step 2 leads there, but the memory protection from step 3 refuses the load. The kernel prints OK and stops the processor.',
        shows: { label: 'mcause', csr: 'mcause' },
      },
    ],
    source: `# The operating system of this project, word for word: its kernel and two user
# programs, A and B. Each program sees only its own pages. A sends B a message
# through the kernel, which adds a tag. B then tries three things it must not do.
.equ VAULT, 0x80001000      # the kernel's secrets, and the message with its tag
.equ KEY1, VAULT + 0x20
.equ KEY2, VAULT + 0x28
.equ UART, 0x10000          # lui puts this at 0x10000000

    auipc a0, 1             # the secrets
    li   a1, 0xa5
    sb   a1, 0(a0)
    la   a0, KEY1
    lui  a1, 0x13370
    slli a1, a1, 32
    ori  a1, a1, 0x5a5
    sd   a1, 0(a0)          # 0x13370000000005a5
    la   a0, KEY2
    lui  a1, 0xcafe
    slli a1, a1, 32
    ori  a1, a1, 0x3c3
    sd   a1, 0(a0)          # 0x0cafe000000003c3

tables:                     # three page tables for A
    la   a0, 0x80008000
    lui  a1, 0x20002
    addi a1, a1, 0x401      # the next table is at 0x80009000
    sd   a1, 0(a0)
    la   a0, 0x80009000
    lui  a1, 0x20003
    addi a1, a1, -0x7ff     # the last one is at 0x8000a000
    sd   a1, 0(a0)
    la   a0, 0x8000a000
    lui  a1, 0x20001
    addi a1, a1, -0x725     # page 0x2000: at 0x80002000, read and run
    sd   a1, 16(a0)
    lui  a1, 0x20001
    addi a1, a1, -0x329     # page 0x3000: at 0x80003000, read and write
    sd   a1, 24(a0)
    la   a0, 0x8000b000     # three page tables for B
    lui  a1, 0x20003
    addi a1, a1, 1
    sd   a1, 0(a0)
    la   a0, 0x8000c000
    lui  a1, 0x20003
    addi a1, a1, 0x401
    sd   a1, 0(a0)
    la   a0, 0x8000d000
    lui  a1, 0x20000
    addi a1, a1, 0x4d7      # page 0x1000: the vault! A mistake on purpose
    sd   a1, 8(a0)
    sd   zero, 24(a0)       # page 0x3000: missing
    lui  a1, 0x20001
    addi a1, a1, 0xdb       # page 0x4000: at 0x80004000, read and run
    sd   a1, 32(a0)
    lui  a1, 0x20001
    addi a1, a1, 0x4d7      # page 0x5000: at 0x80005000, read and write
    sd   a1, 40(a0)

protect:                    # who may use which physical memory
    la   t0, handler
    csrw mtvec, t0
    lui  t0, 0x20000
    addi t0, t0, 0x1ff
    csrw pmpaddr0, t0       # 0x80000000: this code
    lui  t0, 0x20000
    addi t0, t0, 0x5ff
    csrw pmpaddr1, t0       # 0x80001000: the vault
    lui  t0, 0x20001
    addi t0, t0, -0x601
    csrw pmpaddr2, t0       # 0x80002000: the code of A
    lui  t0, 0x20001
    addi t0, t0, -0x201
    csrw pmpaddr3, t0       # 0x80003000: the data of A
    lui  t0, 0x20001
    addi t0, t0, 0x1ff
    csrw pmpaddr4, t0       # 0x80004000: the code of B
    lui  t0, 0x20001
    addi t0, t0, 0x5ff
    csrw pmpaddr5, t0       # 0x80005000: the data of B
    lui  t0, 0x20003
    addi t0, t0, -1
    csrw pmpaddr6, t0       # 0x80008000 to 0x8000ffff: page tables
    li   t1, 0x99           # page tables: read only, locked
    slli t1, t1, 8
    ori  t1, t1, 0x9b       # data of B: read and write, locked
    slli t1, t1, 8
    ori  t1, t1, 0x9d       # code of B: read and run, locked
    slli t1, t1, 8
    ori  t1, t1, 0x9b
    slli t1, t1, 8
    ori  t1, t1, 0x9d
    slli t1, t1, 8
    ori  t1, t1, 0x18       # vault: nothing for user programs
    slli t1, t1, 8
    ori  t1, t1, 0x18       # this code: nothing for user programs
    csrw pmpcfg0, t1

start_a:
    li   t0, 8              # satp: translate with the tables of A
    slli t0, t0, 16
    ori  t0, t0, 1
    slli t0, t0, 44
    lui  t1, 0x80
    ori  t1, t1, 8
    or   t0, t0, t1
    csrw satp, t0
    sfence.vma
    lui  t0, 2
    csrw mepc, t0           # A starts at its address 0x2000
    li   t2, 3
    slli t2, t2, 11
    csrc mstatus, t2        # MPP = 0: mret goes to user mode
    li   t0, 0;  li t1, 0;  li t2, 0;  li a0, 0;  li a1, 0
    mret

handler:                    # every exception comes here
    csrr t0, mcause
    li   t1, 8              # 8: call from user mode
    bne  t0, t1, no_call
    li   t1, 3              # call 3: send a message
    bne  a7, t1, no_send
    csrr t0, satp
    andi t0, t0, 1
    bne  t0, zero, refuse   # only A may send
    la   t0, VAULT
    ld   t3, 32(t0)
    ld   t4, 40(t0)
    mv   t5, a0
    li   t6, -1
    srli t6, t6, 3          # P = 2^61 - 1
    mul  t1, t3, t5         # tag = (key 1 * message + key 2) mod P
    mulhu t2, t3, t5
    slli t2, t2, 3
    srli t5, t1, 61
    or   t2, t2, t5
    and  t1, t1, t6
    add  t1, t1, t2
    add  t1, t1, t4
    srli t2, t1, 61
    and  t1, t1, t6
    add  t1, t1, t2
    bltu t1, t6, . + 8
    sub  t1, t1, t6
    sd   a0, 64(t0)         # keeps the message and the tag
    sd   t1, 72(t0)
    lui  t0, UART
    li   t1, 'I';  sb t1, 0(t0)
    li   t1, 'P';  sb t1, 0(t0)
    li   t1, 'C';  sb t1, 0(t0)
    li   t1, '_';  sb t1, 0(t0)

start_b:
    li   t0, 8              # satp: translate with the tables of B
    slli t0, t0, 16
    ori  t0, t0, 2
    slli t0, t0, 44
    lui  t1, 0x80
    ori  t1, t1, 0xb
    or   t0, t0, t1
    csrw satp, t0
    sfence.vma
    lui  t0, 4
    csrw mepc, t0           # B starts at its address 0x4000
    li   t0, 0;  li t1, 0;  li t2, 0;  li t3, 0;  li t4, 0;  li t5, 0;  li t6, 0
    li   a0, 0;  li a1, 0;  li a2, 0;  li a3, 0;  li a4, 0;  li a5, 0;  li a6, 0
    li   a7, 0;  li ra, 0;  li sp, 0;  li gp, 0;  li tp, 0;  li s0, 0;  li s1, 0
    li   s2, 0;  li s3, 0;  li s4, 0;  li s5, 0;  li s6, 0;  li s7, 0;  li s8, 0
    li   s9, 0;  li s10, 0; li s11, 0
    mret                    # B finds nothing of A in the registers

no_send:
    li   t1, 4              # call 4: is the stored message genuine?
    bne  a7, t1, refuse
    csrr t0, satp
    andi t0, t0, 1
    beq  t0, zero, refuse   # only B may ask
    csrr t0, mepc
    addi t0, t0, 4
    csrw mepc, t0
    la   t0, VAULT
    ld   t3, 32(t0)
    ld   t4, 40(t0)
    ld   t5, 64(t0)
    xor  t5, t5, a0         # B may change bits of the message, as a test
    ld   t0, 72(t0)
    li   t6, -1
    srli t6, t6, 3
    mul  t1, t3, t5         # the tag again
    mulhu t2, t3, t5
    slli t2, t2, 3
    srli t5, t1, 61
    or   t2, t2, t5
    and  t1, t1, t6
    add  t1, t1, t2
    add  t1, t1, t4
    srli t2, t1, 61
    and  t1, t1, t6
    add  t1, t1, t2
    bltu t1, t6, . + 8
    sub  t1, t1, t6
    bne  t1, t0, wrong_tag
    lui  t0, UART
    li   t1, 'M';  sb t1, 0(t0)
    li   t1, 'A';  sb t1, 0(t0)
    li   t1, 'C';  sb t1, 0(t0)
    li   t1, '_';  sb t1, 0(t0)
    li   a0, 1              # yes
    li   t0, 0;  li t1, 0;  li t2, 0;  li t3, 0;  li t4, 0;  li t5, 0;  li t6, 0
    mret
wrong_tag:
    lui  t0, UART
    li   t1, 'R';  sb t1, 0(t0)
    li   t1, 'E';  sb t1, 0(t0)
    li   t1, 'J';  sb t1, 0(t0)
    li   t1, '_';  sb t1, 0(t0)
    li   a0, 0              # no
    li   t0, 0;  li t1, 0;  li t2, 0;  li t3, 0;  li t4, 0;  li t5, 0;  li t6, 0
    mret
refuse:
    csrr t0, mepc
    addi t0, t0, 4
    csrw mepc, t0
    li   a0, -1
    li   t0, 0;  li t1, 0
    mret

no_call:
    li   t1, 13             # 13: page fault at a load
    bne  t0, t1, no_page
    csrr t0, mepc
    addi t0, t0, 4
    csrw mepc, t0           # goes on behind the load
    lui  t0, UART
    li   t1, 'M';  sb t1, 0(t0)
    li   t1, 'M';  sb t1, 0(t0)
    li   t1, 'U';  sb t1, 0(t0)
    li   t1, '_';  sb t1, 0(t0)
    li   t0, 0;  li t1, 0
    mret
no_page:
    li   t1, 5              # 5: load refused by memory protection
    bne  t0, t1, stop
    lui  t0, UART
    li   t1, 'O';  sb t1, 0(t0)
    li   t1, 'K';  sb t1, 0(t0)
    li   t1, '\\n'; sb t1, 0(t0)
stop:
    wfi
    j    stop

.balign 0x2000              # program A, which sees this place as 0x2000
    lui  a0, 0x5eedd
    addi a0, a0, -0x502     # the message, 0x5eedcafe
    lui  a1, 3
    sd   a0, 0(a1)          # into its page 0x3000 and back
    ld   a0, 0(a1)
    li   a7, 3
    ecall                   # sends it
    j    . - 4

.balign 0x2000              # program B, which sees this place as 0x4000
    li   a7, 4
    li   a0, 0
    ecall                   # is the message genuine? yes
    lui  a1, 5
    sd   a0, 0(a1)          # the answer, into its page 0x5000
    li   a0, 1
    ecall                   # and with one bit changed? no
    lui  a0, 3
    ld   a1, 0(a0)          # the address of A's data: no such page here
    lui  a0, 1
    ld   a1, 0(a0)          # the vault: refused by memory protection
    j    . - 4
`,
  },
]);
