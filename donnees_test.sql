-- Script de données de test pour Viarizon Suite ITN
-- À exécuter dans phpMyAdmin pour ajouter des clients et projets factices

-- ==============================
-- CLIENTS B2B (Entreprises)
-- ==============================
INSERT INTO info_client_b2b (UC_id, nom, siret, telephone, mail, adresse, isClient) VALUES
-- Clients actifs
('CLT-B2B001', 'TechnoSoft Solutions', '12345678901234', '01.23.45.67.89', 'contact@technosoft.fr', '15 Rue de la Innovation, 75001 Paris', 1),
('CLT-B2B002', 'WebCreativ Agency', '23456789012345', '02.34.56.78.90', 'hello@webcreativ.com', '8 Avenue du Design, 69002 Lyon', 1),
('CLT-B2B003', 'DataFlow Systems', '34567890123456', '03.45.67.89.01', 'info@dataflow.fr', '22 Boulevard des Données, 31000 Toulouse', 1),
('CLT-B2B004', 'CloudNine Hosting', '45678901234567', '04.56.78.90.12', 'support@cloudnine.fr', '5 Place du Cloud, 13001 Marseille', 1),
('CLT-B2B005', 'InnovateTech', '56789012345678', '05.67.89.01.23', 'team@innovatetech.fr', '12 Rue Future, 44000 Nantes', 1),

-- Prospects
('PROS-B2B001', 'StartupNext', '67890123456789', '06.78.90.12.34', 'ceo@startupnext.fr', '3 Incubateur Street, 35000 Rennes', 0),
('PROS-B2B002', 'DigitalFirst Corp', '78901234567890', '07.89.01.23.45', 'contact@digitalfirst.com', '18 Digital Avenue, 67000 Strasbourg', 0),
('PROS-B2B003', 'FutureSoft Ltd', '89012345678901', '08.90.12.34.56', 'info@futuresoft.co.uk', '25 Tech Park, 59000 Lille', 0);

-- ==============================
-- CLIENTS B2C (Particuliers)
-- ==============================
INSERT INTO info_client_b2c (UC_id, nom, prenom, telephone, mail, adresse, isClient) VALUES
-- Clients actifs
('CLT-B2C001', 'Martin', 'Jean-Pierre', '09.12.34.56.78', 'jp.martin@email.com', '42 Rue des Lilas, 75014 Paris', 1),
('CLT-B2C002', 'Dubois', 'Marie-Claire', '09.23.45.67.89', 'mc.dubois@gmail.com', '7 Avenue Mozart, 69003 Lyon', 1),
('CLT-B2C003', 'Rousseau', 'Alexandre', '09.34.56.78.90', 'a.rousseau@outlook.fr', '15 Impasse du Bonheur, 31200 Toulouse', 1),
('CLT-B2C004', 'Leclerc', 'Sophie', '09.45.67.89.01', 's.leclerc@yahoo.fr', '8 Place de la Paix, 13005 Marseille', 1),

-- Prospects
('PROS-B2C001', 'Moreau', 'Julien', '09.56.78.90.12', 'j.moreau@free.fr', '23 Rue du Commerce, 44100 Nantes', 0),
('PROS-B2C002', 'Laurent', 'Isabelle', '09.67.89.01.23', 'i.laurent@sfr.fr', '11 Boulevard Victor Hugo, 35200 Rennes', 0),
('PROS-B2C003', 'Bernard', 'Philippe', '09.78.90.12.34', 'p.bernard@orange.fr', '6 Rue Principale, 67200 Strasbourg', 0);

-- ==============================
-- PROJETS
-- ==============================
INSERT INTO project (UC_id, projectName, TechDocumentRef, devisRef, contratRef, status, FinishedDate) VALUES
-- Projets terminés
('CLT-B2B001', 'Site Web Vitrine + E-commerce', 'TECH-2024-001', 'DEV-2024-001', 'CONT-2024-001', 1, '2024-09-15'),
('CLT-B2B002', 'Refonte Identité Visuelle', 'TECH-2024-002', 'DEV-2024-002', 'CONT-2024-002', 1, '2024-08-22'),
('CLT-B2C001', 'Site Portfolio Personnel', 'TECH-2024-003', 'DEV-2024-003', 'CONT-2024-003', 1, '2024-07-10'),

-- Projets en cours
('CLT-B2B003', 'Application Mobile iOS/Android', 'TECH-2024-004', 'DEV-2024-004', 'CONT-2024-004', 0, NULL),
('CLT-B2B004', 'Infrastructure Cloud AWS', 'TECH-2024-005', 'DEV-2024-005', 'CONT-2024-005', 0, NULL),
('CLT-B2C002', 'Boutique en ligne Artisanat', 'TECH-2024-006', 'DEV-2024-006', 'CONT-2024-006', 0, NULL),
('CLT-B2B005', 'Système de Gestion Interne', 'TECH-2024-007', 'DEV-2024-007', 'CONT-2024-007', 0, NULL),

-- Projets suspendus
('CLT-B2C003', 'Blog Personnel & SEO', 'TECH-2024-008', 'DEV-2024-008', 'CONT-2024-008', 2, NULL),

-- Projets prospects (pas encore signés)
('PROS-B2B001', 'MVP Startup Platform', 'TECH-2024-009', 'DEV-2024-009', NULL, 0, NULL),
('PROS-B2C001', 'Site Mariage & Événements', 'TECH-2024-010', 'DEV-2024-010', NULL, 0, NULL);

-- ==============================
-- RÉFÉRENCES DOCUMENTS B2B
-- ==============================
INSERT INTO document_b2b (UC_id, typeOfDocument, documentRef) VALUES
('CLT-B2B001', 'DEVIS', 'DEV-2024-001'),
('CLT-B2B001', 'CONTRAT', 'CONT-2024-001'),
('CLT-B2B001', 'FACTURE', 'FAC-2024-001'),
('CLT-B2B001', 'TECH', 'TECH-2024-001'),

('CLT-B2B002', 'DEVIS', 'DEV-2024-002'),
('CLT-B2B002', 'CONTRAT', 'CONT-2024-002'),
('CLT-B2B002', 'FACTURE', 'FAC-2024-002'),
('CLT-B2B002', 'TECH', 'TECH-2024-002'),

('CLT-B2B003', 'DEVIS', 'DEV-2024-004'),
('CLT-B2B003', 'CONTRAT', 'CONT-2024-004'),
('CLT-B2B003', 'TECH', 'TECH-2024-004'),

('CLT-B2B004', 'DEVIS', 'DEV-2024-005'),
('CLT-B2B004', 'CONTRAT', 'CONT-2024-005'),
('CLT-B2B004', 'TECH', 'TECH-2024-005'),

('CLT-B2B005', 'DEVIS', 'DEV-2024-007'),
('CLT-B2B005', 'CONTRAT', 'CONT-2024-007'),
('CLT-B2B005', 'TECH', 'TECH-2024-007'),

('PROS-B2B001', 'DEVIS', 'DEV-2024-009'),
('PROS-B2B001', 'TECH', 'TECH-2024-009');

-- ==============================
-- RÉFÉRENCES DOCUMENTS B2C
-- ==============================
INSERT INTO document_b2c (UC_id, typeOfDocument, documentRef) VALUES
('CLT-B2C001', 'DEVIS', 'DEV-2024-003'),
('CLT-B2C001', 'CONTRAT', 'CONT-2024-003'),
('CLT-B2C001', 'FACTURE', 'FAC-2024-003'),
('CLT-B2C001', 'TECH', 'TECH-2024-003'),

('CLT-B2C002', 'DEVIS', 'DEV-2024-006'),
('CLT-B2C002', 'CONTRAT', 'CONT-2024-006'),
('CLT-B2C002', 'TECH', 'TECH-2024-006'),

('CLT-B2C003', 'DEVIS', 'DEV-2024-008'),
('CLT-B2C003', 'CONTRAT', 'CONT-2024-008'),
('CLT-B2C003', 'TECH', 'TECH-2024-008'),

('CLT-B2C004', 'DEVIS', 'DEV-2024-011'),
('CLT-B2C004', 'TECH', 'TECH-2024-011'),

('PROS-B2C001', 'DEVIS', 'DEV-2024-010'),
('PROS-B2C001', 'TECH', 'TECH-2024-010');

-- ==============================
-- VÉRIFICATION DES DONNÉES
-- ==============================
-- Compter les clients
SELECT 'Clients B2B' as Type, COUNT(*) as Total FROM info_client_b2b
UNION ALL
SELECT 'Clients B2C', COUNT(*) FROM info_client_b2c
UNION ALL
SELECT 'Projets', COUNT(*) FROM project
UNION ALL
SELECT 'Docs B2B', COUNT(*) FROM document_b2b
UNION ALL
SELECT 'Docs B2C', COUNT(*) FROM document_b2c;

-- Afficher un résumé
SELECT 
    'RÉSUMÉ' as Info,
    (SELECT COUNT(*) FROM info_client_b2b WHERE isClient=1) as 'Clients B2B',
    (SELECT COUNT(*) FROM info_client_b2b WHERE isClient=0) as 'Prospects B2B',
    (SELECT COUNT(*) FROM info_client_b2c WHERE isClient=1) as 'Clients B2C',
    (SELECT COUNT(*) FROM info_client_b2c WHERE isClient=0) as 'Prospects B2C',
    (SELECT COUNT(*) FROM project WHERE status=1) as 'Projets Terminés',
    (SELECT COUNT(*) FROM project WHERE status=0) as 'Projets En Cours',
    (SELECT COUNT(*) FROM project WHERE status=2) as 'Projets Suspendus';