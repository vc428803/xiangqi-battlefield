-- Separate sessions draw different closed pools against the SAME remaining ten daily slots.
select dao_peak.draw(test_pool(7+(:client_id % 2)));
