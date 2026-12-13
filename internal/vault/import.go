package vault

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

func (s *Store) Import(path string) (int, error) {
	if !s.Touch() {
		return 0, ErrLocked
	}
	var old struct {
		Keys []struct {
			Provider, Label, Value, Notes, Type string
			Project                             string `json:"project_id"`
		}
		Projects []struct{ ID, Name string }
	}
	b, err := read(path, 32<<20)
	defer clear(b)
	if err != nil || json.Unmarshal(b, &old) != nil || old.Keys == nil {
		return 0, errors.New("请选择旧版 vault.json 文件")
	}
	projects := map[string]string{}
	for _, p := range old.Projects {
		projects[p.ID] = p.Name
	}
	db := s.clone()
	n := 0
	for i, v := range old.Keys {
		x := Item{Label: v.Label, Provider: v.Provider, Notes: v.Notes, Env: v.Type, Project: projects[v.Project], Kind: "api", Fields: []Field{{"API_KEY", v.Value}}}
		if x.Provider == "" {
			x.Provider = "custom"
		}
		if x.Env == "" {
			x.Env = "dev"
		}
		if x.Project == "" {
			x.Project = v.Project
		}
		if strings.TrimSpace(x.Label) == "" {
			x.Label = x.Provider
		}
		duplicate := false
		for _, p := range db.Items {
			if p.Provider == strings.ToLower(x.Provider) && p.Project == x.Project && p.Env == x.Env && p.Kind == "api" && p.Fields[0].Value == v.Value {
				duplicate = true
				break
			}
		}
		if duplicate {
			continue
		}
		label := x.Label
		for j := 2; ; j++ {
			if err := validate(&x, nil); err != nil {
				return 0, fmt.Errorf("第 %d 条格式不兼容，未导入任何条目", i+1)
			}
			if _, e := put(&db, x); e == nil {
				break
			}
			x.Label = fmt.Sprintf("%s (%d)", label, j)
		}
		n++
	}
	if n == 0 {
		return 0, nil
	}
	if err := s.save(db, false); err != nil {
		return 0, err
	}
	return n, nil
}
