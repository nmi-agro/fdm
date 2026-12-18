-- Coat colours become the codes of the RVO reference list, as 'rvo_' + code (enum l_coatcolor,
-- next migration). Until now l_coatcolor was free text; only the animals import filled it, with
-- RVO's description or, without one, the code. A code gets the prefix; other values are cleared,
-- so the column can change type. Fetching the animals from RVO again fills in the code.
UPDATE "fdm"."animals"
SET "l_coatcolor" = CASE
  WHEN upper(trim("l_coatcolor")) IN ('ABO', 'ACP', 'APP', 'AR', 'ASP', 'AZ', 'BB', 'BBP', 'BLP', 'BMP', 'BNP', 'BOP', 'BPP', 'BR', 'BRP', 'BSP', 'BTP', 'BZ', 'CCP', 'CHP', 'CRE', 'DBP', 'DK', 'EB', 'EG', 'ER', 'EW', 'EZ', 'FOP', 'FRP', 'FSP', 'GBP', 'GCP', 'GIP', 'GNP', 'GRS', 'GVP', 'GZP', 'ICP', 'ISP', 'KBP', 'KOP', 'KSP', 'KVP', 'KZP', 'LBP', 'LPP', 'LVP', 'MEP', 'MKP', 'MR', 'MSP', 'MVP', 'MZ', 'OOP', 'OV', 'OVP', 'PAL', 'PBP', 'PLP', 'POP', 'RB', 'RBP', 'RNP', 'ROP', 'RSP', 'RTP', 'RVP', 'RW', 'SAP', 'SBP', 'SCP', 'SFP', 'SMP', 'SNP', 'SOP', 'SPP', 'STH', 'SYP', 'TBP', 'TSP', 'VAP', 'VB', 'VHP', 'VMP', 'VOS', 'VPP', 'VRP', 'VSP', 'VTP', 'VZP', 'WBP', 'WIP', 'WKP', 'ZAP', 'ZB', 'ZBP', 'ZIP', 'ZNP', 'ZPP', 'ZVP', 'ZW', 'ZWP', 'ZWW', 'ZZP')
  THEN 'rvo_' || upper(trim("l_coatcolor"))
  ELSE NULL
END
WHERE "l_coatcolor" IS NOT NULL;
