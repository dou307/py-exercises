# 超纲题归档

`cc98-th-062` 是“方法重写”判断题，考查教材 8.4 继承与方法重写，属于本学期排除的教材 8.3–8.5 OOP 进阶内容。因此它已从当前 `scripts/cc98_bank.json` 的 `theory` 数组下线。

`excluded_questions.json` 无损保存题目对象、原 `theory` 索引、前驱 ID、下线日期和排除规则。题目原来位于 `cc98-th-061` 之后。

12-29 最终删节表公布后，可从站点根目录执行以下命令恢复题目并重建题库与 Pages。

```powershell
python -X utf8 archive\excluded-out-of-scope\restore.py --restore all --rebuild
```

恢复脚本会跳过已经存在的题目。若恢复后总题数变为 501，还需同步更新 `scripts/build_dataset.py` 与 `tests/test_site.py` 的数量断言。
