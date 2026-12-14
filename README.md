# Russian Language for SEA Mission II

An editable 2027 Russian curriculum with a polished Word guide and a responsive web planner.

## Schedule and total

- Spring: January 25–April 25, two lessons per week, 26 lessons.
- Finals pause: April 26–May 11, no scheduled lessons.
- Summer: May 12–July 31, three lessons per week, 36 lessons.
- Total: **62 lessons across 25 instructional weeks**.

## Use the planner

Serve the repository with any static web server. For example:

```sh
ruby -run -e httpd . -p 8000
```

Then open `http://localhost:8000`.

Edits are saved to the browser immediately. To save to GitHub, select **Connect GitHub** and provide a fine-grained personal access token with `Contents: read and write` access to this repository. The token is stored only in `sessionStorage`, so closing the browser tab removes it. Each save fetches the newest curriculum, merges only the changed lesson IDs, and commits the updated `data/curriculum.json` file.

## Rebuild the curriculum and Word guide

Run:

```sh
python tools/build_curriculum.py
```

The generator creates `data/curriculum.json` and `Russian_Learning_Curriculum_2027.docx` from the same curriculum source.
