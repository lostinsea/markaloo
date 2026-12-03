# Documentation workflow

The flowchart appears after the introductory notes.

## Diagram: End-to-end documentation pipeline

```mermaid
flowchart TB
    A([Request received]) --> B[Create a case record]
    B --> C{Kind of request}
    C -->|Correction| D[Read the original]
    C -->|Example| E[Draft a sample]
    C -->|New workflow| F[Interview the owners]
    D & E & F --> G[Create Markdown draft]
    G --> H[Check its links]
    G --> I[Inspect tables]
    G --> J[Preview diagrams]
    H & I & J --> K{All checks pass}
    K -->|No| L[Record exact failures]
    L --> G
    K -->|Yes| M[Request independent review]
    M --> N{Agreement on scope}
    N -->|No| O[Resolve conflicting feedback]
    O --> M
    N -->|Yes| P[Freeze approved revision]
    P --> Q[Update the navigation index]
    P --> R[Record the decision]
    Q & R --> S([Deliver the approved draft])
    classDef checkpoint fill:#d5eef5,stroke:#36798e,color:#183d46
    class C,K,N checkpoint
```

## After the diagram

The delivered draft becomes the new reference.
