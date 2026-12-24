// Schéma du graphe BaseFerRhin (instance Neo4j dédiée data/neo4j, ports 7476/7689).
// Chaque instruction se termine par « ; » puis un saut de ligne (séparateur de apply_schema).
// Unicité : un nœud par identifiant métier. La recherche texte de l'assistant passe par
// toLower(... CONTAINS ...) — pas besoin d'index fulltext pour 503 sites.

CREATE CONSTRAINT site_id_unique IF NOT EXISTS
FOR (s:Site) REQUIRE s.site_id IS UNIQUE;

CREATE CONSTRAINT phase_id_unique IF NOT EXISTS
FOR (p:Phase) REQUIRE p.phase_id IS UNIQUE;

CREATE CONSTRAINT source_id_unique IF NOT EXISTS
FOR (n:Source) REQUIRE n.source_id IS UNIQUE;

CREATE CONSTRAINT ref_id_unique IF NOT EXISTS
FOR (r:Ref) REQUIRE r.ref_id IS UNIQUE;

CREATE CONSTRAINT nature_name_unique IF NOT EXISTS
FOR (n:Nature) REQUIRE n.name IS UNIQUE;

CREATE CONSTRAINT period_name_unique IF NOT EXISTS
FOR (p:Period) REQUIRE p.name IS UNIQUE;

CREATE CONSTRAINT author_name_unique IF NOT EXISTS
FOR (a:Author) REQUIRE a.name IS UNIQUE;

CREATE CONSTRAINT method_name_unique IF NOT EXISTS
FOR (m:Method) REQUIRE m.name IS UNIQUE;

CREATE CONSTRAINT year_label_unique IF NOT EXISTS
FOR (y:Year) REQUIRE y.label IS UNIQUE;

CREATE CONSTRAINT occupation_value_unique IF NOT EXISTS
FOR (o:Occupation) REQUIRE o.value IS UNIQUE;