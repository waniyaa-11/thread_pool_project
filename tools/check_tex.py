import re, sys
s = open(sys.argv[1], encoding="utf-8").read()
body = re.sub(r"\\begin\{lstlisting\}.*?\\end\{lstlisting\}", "", s, flags=re.S)
body = re.sub(r"(?<!\\)%.*", "", body)
opens = len(re.findall(r"(?<!\\)\{", body))
closes = len(re.findall(r"(?<!\\)\}", body))
print("brace balance (open - close):", opens - closes)
for env in ["figure", "table", "tikzpicture", "axis", "tabularx", "tabular", "itemize",
            "enumerate", "lstlisting", "titlepage", "equation", "document"]:
    b = len(re.findall(r"\\begin\{%s\}" % env, s))
    e = len(re.findall(r"\\end\{%s\}" % env, s))
    print(f"  {env:12s} begin={b} end={e}" + ("   <-- UNBALANCED" if b != e else ""))
codes = re.findall(r"\\code\{([^}]*)\}", s)
print("code args containing % or #:", [c for c in codes if "%" in c or "#" in c])
refs = set(re.findall(r"\\ref\{([^}]+)\}", s))
labels = set(re.findall(r"\\label\{([^}]+)\}", s))
print("refs without label:", sorted(refs - labels))
print("lines:", s.count("\n"))
