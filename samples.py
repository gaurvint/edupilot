"""Regenerate the three example decks from original course notes."""
from learning.notes import analyse
from pathlib import Path
import json

samples = [
("distributed", "Distributed Systems", "Network", """A vector clock records causal relationships among events using one logical counter for each process.

Lamport clocks assign increasing timestamps to causally ordered events.

A distributed snapshot captures process states and messages in transit to form a consistent global view.

Eventual consistency means that replicas converge if updates stop and synchronization continues.

Linearizability makes each completed operation appear to take effect at a single instant between invocation and response.

A quorum is a set of participants whose responses are sufficient to make a decision.

Two-phase commit asks participants to prepare before the coordinator communicates a final commit or abort decision.

Replication keeps copies of data on multiple machines to improve availability or durability.

Fault tolerance allows a service to continue operating despite specified component failures.

A heartbeat is a periodic message that helps another node suspect a failure after a timeout.

Leader election is the process of selecting a coordinator among participating nodes.

Idempotence means that repeating an operation has the same intended effect as applying it once."""),
("database","Database Management","Database", """A primary key is a unique, non-null identifier for each row of a relational table.

A foreign key refers to a candidate key in a related table and helps maintain referential integrity.

Normalization is the process of organizing relations to reduce redundancy and update anomalies.

Atomicity ensures that a transaction either completes in full or has none of its changes applied.

Durability ensures committed changes survive a system restart under the assumed failure model.

Isolation prevents concurrent transactions from interfering beyond what their isolation level permits.

An index is an auxiliary structure that can speed up reads at the cost of storage and extra write operations.

An inner join returns only row pairs that satisfy the join condition.

A deadlock is a circular wait in which transactions hold resources required by one another.

A view is a named query that presents its result as a virtual table."""),
("os","Operating Systems","Cpu","""A process is an instance of a running program with its own address space and execution state.

A thread is a unit of execution that shares an address space with other units in the same process.

A context switch saves one execution state and restores another so the processor can change tasks.

Paging is a memory management technique that maps fixed-size virtual pages to physical frames.

A page fault is an exception raised when a memory access cannot be served by the current page mapping.

Round robin scheduling gives ready processes a time slice in cyclic order.

A semaphore is a synchronization counter accessed through atomic wait and signal operations.

A mutex is a lock that grants one owner exclusive access to a critical section.""")]
if __name__=='__main__':
    decks=[]
    for i,(key,title,icon,raw) in enumerate(samples):
        rows=raw.split('\n\n')
        deck=analyse(['\n\n'.join(rows[j:j+4]) for j in range(0,len(rows),4)])
        decks.append(dict(id=key,title=title,icon=icon,kind='Sample notes',color=i,stats={},exam='',**deck))
        print(title, [c["term"] for c in deck["cards"]])
    Path('public/samples.json').write_text(json.dumps(decks,indent=2)+'\n')
