# Lists button ids that no test ever names. Run in the source folder:
#   python3 untested-buttons.py "index.html js/*.js" "tests/**/*.mjs"
import re, glob, sys
read = lambda pats: "".join(open(f, encoding="utf-8").read() for p in pats.split() for f in glob.glob(p, recursive=True))
src, tests = read(sys.argv[1]), read(sys.argv[2])
if not src or not tests: sys.exit("No app files or no test files found: check the two patterns.")
ids = {m.group(2) for m in re.finditer(r'<(button|a|label)\b[^>]*?\bid=\\?"([A-Za-z][\w-]*)\\?"', src)}
ids |= {m.group(1) for m in re.finditer(r"\('#([A-Za-z][\w-]*)'\)\.(?:onclick|addEventListener\('click')", src)}
miss = sorted(i for i in ids if not re.search("#" + re.escape(i) + r"(?![\w-])", tests))
print(len(ids), "buttons,", len(miss), "never named in a test:", " ".join(miss)); sys.exit(1 if miss else 0)
