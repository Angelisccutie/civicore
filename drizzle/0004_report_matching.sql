CREATE INDEX reports_open_category_location ON reports (
  json_extract(document,'$.category'),
  json_extract(document,'$.pin.lat')
) WHERE json_extract(document,'$.status') <> 'Resolved';
