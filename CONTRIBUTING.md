# Contribuire a Emergency Operations

|  |  |
| :---- | :---- |
| **Progetto** | Emergency Operations — Territorio Sicuro Consorzio |
| **Team** | Team 3 |
| **Data** | 10/12/2026 |
| **Versione** | v1.1 |

Queste regole valgono per tutti i membri del team.

## Strategia dei branch

- `main`: ramo sempre funzionante, nessun commit diretto;
- `feature/<descrizione>`: nuova funzionalità;
- `fix/<descrizione>`: correzione di un bug;
- `docs/<descrizione>`: modifica della documentazione.

Prima di iniziare:

```bash
git switch main
git pull origin main
git switch -c feature/<descrizione>
```

## Convenzioni dei commit

Usare il formato:

```text
feat: <funzionalità aggiunta>
fix: <correzione applicata>
docs: <documentazione modificata>
```

Esempio: `feat: aggiungi filtro interventi per tecnico`.

## Pull request e review

Ogni modifica su `main` deve passare per Pull/Merge Request:

- almeno un'approvazione da una persona che non ha scritto il cambiamento;
- descrizione breve del problema, della soluzione e dei test eseguiti;
- collegamento alla issue corrispondente;
- nessun segreto, password reale o dato sensibile nel diff.

Una review non deve bloccare il lavoro solo per preferenze personali di stile prive di motivazioni tecniche.
Non approvare una Pull Request senza aver letto il diff e verificato l'impatto della modifica.

## Gestione dei conflitti

Se un conflitto non viene risolto entro dieci minuti, deve essere coinvolto un altro membro del team prima di forzare una scelta.

## Definition of Done

Una issue è completata quando:

1. il codice o la documentazione è stato mergiato su `main`;
2. esiste una verifica attraverso test automatici o passi manuali ripetibili;
3. la issue è stata aggiornata allo stato `fatto`;
4. non sono stati inseriti segreti o dati fittizi utilizzati come credenziali reali;
5. la documentazione correlata è stata aggiornata quando necessario.

## Issue e board

Gli stati della board sono:

`da fare → in corso → in revisione → fatto`
