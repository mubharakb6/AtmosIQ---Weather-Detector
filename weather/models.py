from django.db import models


class Search(models.Model):
    city = models.CharField(max_length=100)
    temperature = models.FloatField()
    searched_at = models.DateTimeField(auto_now_add=True)
