// No allocator, imported runtime, threads or external data. One query copy,
// one scan over packed UTF-16 terms, one byte flag per term. Experimental.
using Word = unsigned short;
static Word terms[32768], input[4096];
static unsigned char matches[2048];
static bool latin(Word c) { return c >= 'a' && c <= 'z'; }
extern "C" {
Word* dictionary() { return terms; }
Word* query() { return input; }
unsigned char* search(unsigned n, unsigned count) {
  if (n > 4096 || count > 2048) return nullptr;
  unsigned offset = 0;
  for (unsigned i = 0; i < count; ++i) {
    if (offset + 2 > 32768) return nullptr;
    const unsigned size = terms[offset++], boundary = terms[offset++];
    if (!size || offset + size > 32768) return nullptr;
    matches[i] = 0;
    for (unsigned at = 0; at + size <= n; ++at) {
      if (input[at] != terms[offset]) continue;
      if (boundary && ((at && latin(input[at-1])) || (at + size < n && latin(input[at+size])))) continue;
      unsigned k = 1;
      while (k < size && terms[offset+k] == input[at+k]) ++k;
      if (k == size) { matches[i] = 1; break; }
    }
    offset += size;
  }
  return matches;
}
}
