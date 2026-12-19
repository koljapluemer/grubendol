the point of this project is to iterate and find a *general* *human-readable* graph system for semantic knowledge (supporting *any* topic/belief about the world), not to overfit on the random examples.
for code changes, commit cleanly to main, do not let branches laying around.

## never write logs into the graph
this is a graph of knowledge about the world. it is NOT your notebook, scratchpad, progress report or diary.
- every record you add must be about the world (questions, assertions, sources, and the links and hyperedges between them) or about another record (assertions with `about`). an assertion must stay true no matter who reads, adds or rates it.
- NEVER record anything about yourself, your session or your method: what you did or didn't read, search, check or verify, what is "not done yet", what you got wrong, todos, caveats for the next agent. not as an assertion, not hidden in its text, not as a new phrase.
- "The full source hasn't been read yet" and "I have read the full source" were exactly this mistake and had to be removed by hand, 90 times over. don't repeat it.
- how a batch of records came about goes in ONE place: the message of the commit that adds them, one or two sentences. nowhere else. don't mix records and code in one commit.
- if you are unsure whether something is a log statement: it is. leave it out.
