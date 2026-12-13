package vault

import "slices"

// A grant never contains arguments, environment values, or credential values.
type Grant struct {
	ID, Field, As, Dir, Program, Fingerprint string
}

func (d *database) dropGrants(id string) {
	d.Grants = slices.DeleteFunc(slices.Clone(d.Grants), func(g Grant) bool { return g.ID == id })
}
func (s *Store) Grants() []Grant {
	if !s.Open() {
		return nil
	}
	return slices.Clone(s.db.Grants)
}
func (s *Store) Allow(g Grant) error {
	if !s.Open() {
		return ErrLocked
	}
	if _, err := s.AgentValue(g.ID, g.Field); err != nil {
		return err
	}
	if g.Program == "" || g.Dir == "" || g.As == "" || len(g.Fingerprint) != 64 {
		return errInvalid
	}
	if slices.Contains(s.db.Grants, g) {
		return nil
	}
	d := s.clone()
	d.Grants = append(slices.Clone(d.Grants), g)
	return s.save(d, false)
}
func (s *Store) Revoke(id string) error {
	if !s.Open() {
		return ErrLocked
	}
	d := s.clone()
	if id == "" {
		d.Grants = nil
	} else {
		d.dropGrants(id)
	}
	if len(d.Grants) == len(s.db.Grants) {
		return nil
	}
	return s.save(d, false)
}
