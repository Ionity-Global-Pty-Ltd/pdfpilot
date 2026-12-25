import io
p = r"E:\.DeepSeek\.pdf-ionity\tools\build-pages.mjs"
t = io.open(p, encoding="utf-8").read()
# The file uses \u2014 escapes for em dashes; rebuild keys accordingly
D = "\\u2014"
reps = [
 ("title: 'Sign PDF Free \\u2014 No Sign-In, Signature On Any Page | PDFPilot'", "title: 'Sign PDF Free \\u2014 No Sign-In, In Your Browser | PDFPilot'"),
 ("desc: 'Sign a PDF in your browser: draw, type or upload a signature, place it on any page, and download. Free, no account, and files never leave your device.'", "desc: 'Sign a PDF in your browser: draw, type or upload a signature, place it on any page, then download. Free, no account, files never leave your device.'"),
 ("title: 'Compress PDF Free \\u2014 Preserve or Aggressive Mode | PDFPilot'", "title: 'Compress PDF Free \\u2014 Preserve or Aggressive | PDFPilot'"),
 ("desc: 'Shrink PDFs in your browser. Preserve mode keeps text, links and bookmarks intact; Aggressive mode converts pages to compressed images for heavy scans.'", "desc: 'Shrink PDFs in your browser. Preserve mode keeps text, links and bookmarks intact; Aggressive mode turns pages into compressed images for heavy scans.'"),
 ("title: 'Merge PDF Free \\u2014 Combine, Reorder & Save Pages | PDFPilot'", "title: 'Merge PDF Free \\u2014 Combine PDFs in Your Browser | PDFPilot'"),
 ("desc: 'Merge multiple PDFs in your browser, reorder pages by dragging, tick pages to keep, and download one combined PDF. Free, no sign-in, on-device.'", "desc: 'Merge PDFs in your browser: reorder pages by dragging, tick the pages to keep and download one combined PDF. Free, no sign-in, processed on your device.'"),
 ("title: 'Split PDF Free \\u2014 By Page Range or Single Pages (ZIP) | PDFPilot'", "title: 'Split PDF Free \\u2014 Page Ranges or Single Pages | PDFPilot'"),
 ("desc: 'Split a PDF online for free: choose page ranges that each become their own PDF, or split every page into single-page PDFs, delivered as a ZIP.'", "desc: 'Split a PDF online for free: choose page ranges that each become their own PDF, or split every page into single-page PDFs and download them as a ZIP.'"),
 ("title: 'Rotate PDF Free \\u2014 Turn Pages & Save Your Changes | PDFPilot'", "title: 'Rotate PDF Free \\u2014 Turn, Delete & Extract Pages | PDFPilot'"),
 ("desc: 'Rotate PDF pages left or right, delete pages you do not need and extract the ones you do. Free, browser-only, no sign-in.'", "desc: 'Rotate PDF pages left or right, delete pages you do not need and extract the ones you do. Free, browser-only and no sign-in \\u2014 files never leave your device.'"),
 ("title: 'JPG to PDF Free \\u2014 PNG, WebP, AVIF & HEIC to PDF Converter | PDFPilot'", "title: 'JPG to PDF Free \\u2014 PNG, WebP, AVIF, HEIC | PDFPilot'"),
 ("desc: 'Convert JPG, PNG (with transparency kept), WebP, AVIF and HEIC into one PDF or separate PDFs. Up to 50 images. Free, no sign-in, nothing uploaded.'", "desc: 'Convert JPG, PNG (transparency kept), WebP, AVIF and HEIC into one PDF or separate PDFs. Up to 50 images. Free, no sign-in, nothing uploaded anywhere.'"),
 ("title: 'PDF to PNG / JPG Free \\u2014 Render Pages & Download ZIP | PDFPilot'", "title: 'PDF to PNG or JPG Free \\u2014 Pages as Images | PDFPilot'"),
 ("desc: 'Turn PDF pages into PNG or JPEG images at 72-600 dpi and download them as one ZIP. Free, in-browser, no account.'", "desc: 'Turn PDF pages into PNG or JPEG images at 72 to 600 dpi and download them as one ZIP. Free, runs in your browser, no account and no uploads.'"),
 ("title: 'PDF to Text Free \\u2014 Extract & Copy PDF Text | PDFPilot'", "title: 'PDF to Text Free \\u2014 Extract Selectable Text | PDFPilot'"),
 ("desc: 'Extract the selectable text from a PDF page by page. Copy it or download .txt files. Free, in-browser, no uploads.'", "desc: 'Extract the selectable text from a PDF page by page. Copy it or download .txt files. Free, in-browser and no uploads \\u2014 scanned pages are flagged for you.'"),
 ("title: 'Free Invoice Template \\u2014 Freelance Invoice PDF Generator | PDFPilot'", "title: 'Free Invoice Template \\u2014 Freelance Invoice PDF | PDFPilot'"),
 ("desc: 'Create a freelance invoice in your browser: custom logo, line items, VAT, discount, payment details and terms. Exports a clean PDF. Free, no sign-in.'", "desc: 'Create a freelance invoice in your browser: custom logo, line items, VAT, discount, payment details and terms. Exports a clean PDF. Free, no sign-in.'"),
 ("title: 'Protect PDF \\u2014 Password Protection (Planned) | PDFPilot'", "title: 'Protect PDF \\u2014 Add a Password (Planned) | PDFPilot'"),
 ("desc: 'Add password protection to a PDF so only people you trust can open it. Planned feature on PDFPilot - free in-browser PDF tools.'", "desc: 'Add a password to a PDF so only people you trust can open it. Planned feature on PDFPilot \\u2014 free in-browser PDF tools by Ionity Global.'"),
 ("title: 'Unlock PDF \\u2014 Remove a Known Password (Planned) | PDFPilot'", "title: 'Unlock PDF \\u2014 Remove a Known Password (Planned) | PDFPilot'"),
 ("desc: 'Remove a password you already know from a PDF so it opens freely. Planned feature on PDFPilot - free in-browser PDF tools.'", "desc: 'Remove a password you already know from a PDF so it opens freely. Planned feature on PDFPilot \\u2014 free in-browser PDF tools by Ionity Global.'"),
]
n = 0
for a, b in reps:
    if a in t:
        t = t.replace(a, b); n += 1
    else:
        print("MISS:", a[:70])
io.open(p, "w", encoding="utf-8", newline="\n").write(t)
print("replaced", n, "of", len(reps))
